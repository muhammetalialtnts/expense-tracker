"""Transactions for the signed-in user. A transfer is written, changed and deleted as one unit.

Every request runs in a single database transaction (see `app/core/db.py`), so both rows of a
transfer are saved together or not at all.
"""

import uuid
from dataclasses import replace
from datetime import date

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Account, Category, EntryType, RecurringPayment, Transaction, User
from app.modules.accounts import repository as accounts
from app.modules.categories import repository as categories
from app.modules.households import transaction_sync
from app.modules.receipts import repository as receipts
from app.modules.receipts.storage import ReceiptStore
from app.modules.tags import repository as tags
from app.modules.transactions import repository
from app.modules.transactions.errors import (
    InvalidTransactionError,
    OccurrenceAlreadyPostedError,
    TransactionNotFoundError,
)
from app.modules.transactions.repository import (
    DuplicateOccurrenceError,
    ExportRow,
    TransactionView,
)
from app.modules.transactions.schemas import (
    TransactionCreate,
    TransactionFilters,
    TransactionType,
    TransactionUpdate,
)

_CATEGORY_ENTRY_TYPES = {
    TransactionType.EXPENSE: EntryType.EXPENSE,
    TransactionType.INCOME: EntryType.INCOME,
}


async def _own_account(session: AsyncSession, user: User, account_id: uuid.UUID) -> Account:
    found = await accounts.get_account(session, user.id, account_id)
    if found is None:
        raise InvalidTransactionError("The account does not exist")
    return found.account


async def _own_category(
    session: AsyncSession, user: User, category_id: uuid.UUID, entry_type: EntryType
) -> Category:
    category = await categories.get_category(session, user.id, category_id)
    if category is None:
        raise InvalidTransactionError("The category does not exist")
    if category.kind.value != entry_type.value:
        raise InvalidTransactionError(f"An {entry_type.value} needs a {entry_type.value} category")
    return category


async def _check_own_tags(session: AsyncSession, user: User, tag_ids: list[uuid.UUID]) -> None:
    """Unknown ids and other users' ids fail alike, so nothing reveals which tags exist."""
    if tag_ids and await tags.count_owned(session, user.id, tag_ids) != len(tag_ids):
        raise InvalidTransactionError("One or more tags do not exist")


def _check_transfer_accounts(source: Account, destination: Account) -> None:
    if source.id == destination.id:
        raise InvalidTransactionError("A transfer needs two different accounts")
    if source.currency != destination.currency:
        # Converting between currencies is out of scope (see the multi-currency backlog item).
        raise InvalidTransactionError("Transfers are only possible between same-currency accounts")


async def _get_or_404(
    session: AsyncSession, user: User, transaction_id: uuid.UUID
) -> TransactionView:
    view = await repository.get_transaction(session, user.id, transaction_id)
    if view is None:
        raise TransactionNotFoundError
    return (await _with_receipt_counts(session, user, [view]))[0]


async def _with_receipt_counts(
    session: AsyncSession, user: User, views: list[TransactionView]
) -> list[TransactionView]:
    counts = await receipts.counts_for_transactions(
        session, user.id, [view.entry.id for view in views]
    )
    return [replace(view, receipt_count=counts.get(view.entry.id, 0)) for view in views]


async def list_transactions(
    session: AsyncSession, user: User, filters: TransactionFilters, *, limit: int, offset: int
) -> tuple[list[TransactionView], int]:
    views, total = await repository.list_transactions(
        session, user.id, filters, limit=limit, offset=offset
    )
    return await _with_receipt_counts(session, user, views), total


async def list_export_rows(
    session: AsyncSession, user: User, filters: TransactionFilters
) -> list[ExportRow]:
    return await repository.list_export_rows(session, user.id, filters)


async def get_transaction(
    session: AsyncSession, user: User, transaction_id: uuid.UUID
) -> TransactionView:
    return await _get_or_404(session, user, transaction_id)


async def create_transaction(
    session: AsyncSession, user: User, data: TransactionCreate
) -> TransactionView:
    account = await _own_account(session, user, data.account_id)
    await _check_own_tags(session, user, data.tag_ids)
    shared = {
        "user_id": user.id,
        "amount_minor": data.amount_minor,
        "currency": account.currency,
        "occurred_on": data.occurred_on,
        "payee": data.payee,
        "note": data.note,
    }
    if data.type is TransactionType.TRANSFER:
        assert data.to_account_id is not None  # guaranteed by TransactionCreate
        destination = await _own_account(session, user, data.to_account_id)
        _check_transfer_accounts(account, destination)
        group_id = uuid.uuid4()
        outgoing = Transaction(
            **shared, account_id=account.id, type=EntryType.TRANSFER_OUT, transfer_group_id=group_id
        )
        incoming = Transaction(
            **shared,
            account_id=destination.id,
            type=EntryType.TRANSFER_IN,
            transfer_group_id=group_id,
        )
        await repository.add_entries(session, outgoing, incoming)
        await tags.replace_transaction_tags(session, outgoing.id, data.tag_ids)
        return await _get_or_404(session, user, outgoing.id)

    entry_type = _CATEGORY_ENTRY_TYPES[data.type]
    assert data.category_id is not None  # guaranteed by TransactionCreate
    await _own_category(session, user, data.category_id, entry_type)
    entry = Transaction(
        **shared, account_id=account.id, type=entry_type, category_id=data.category_id
    )
    await repository.add_entries(session, entry)
    await tags.replace_transaction_tags(session, entry.id, data.tag_ids)
    return await _get_or_404(session, user, entry.id)


_SHARED_FIELDS = {"amount_minor", "occurred_on", "payee", "note"}


async def update_transaction(
    session: AsyncSession, user: User, transaction_id: uuid.UUID, data: TransactionUpdate
) -> TransactionView:
    """Apply only the fields sent; a transfer's two rows change together."""
    await transaction_sync.lock_transaction(session, user, transaction_id)
    entry = (await _get_or_404(session, user, transaction_id)).entry
    sent = data.model_fields_set
    shared = data.model_dump(include=_SHARED_FIELDS & sent)
    if data.tag_ids is not None:
        await _check_own_tags(session, user, data.tag_ids)
        # Tags hang on the row the API shows (a transfer's outgoing row).
        await tags.replace_transaction_tags(session, entry.id, data.tag_ids)

    if entry.type is EntryType.TRANSFER_OUT:
        if "category_id" in sent:
            raise InvalidTransactionError("A transfer has no category")
        await _update_transfer(session, user, entry, data, shared)
    else:
        if "to_account_id" in sent:
            raise InvalidTransactionError("Only transfers have a to_account_id")
        if entry.type is EntryType.REPAYMENT and "category_id" in sent:
            raise InvalidTransactionError("A repayment has no category")
        await _update_single(session, user, entry, data, shared)
        # A split with a household follows the change, or refuses it (409).
        await transaction_sync.sync_split(session, entry)
        await transaction_sync.check_settlement(session, entry)

    await session.flush()
    # `updated_at` is set by the database, so reload the row rather than leave it expired.
    await session.refresh(entry)
    return await _get_or_404(session, user, transaction_id)


async def _update_single(
    session: AsyncSession,
    user: User,
    entry: Transaction,
    data: TransactionUpdate,
    shared: dict[str, object],
) -> None:
    if data.account_id is not None:
        account = await _own_account(session, user, data.account_id)
        entry.account_id = account.id
        entry.currency = account.currency
    if data.category_id is not None:
        await _own_category(session, user, data.category_id, entry.type)
        entry.category_id = data.category_id
    for field, value in shared.items():
        setattr(entry, field, value)


async def _update_transfer(
    session: AsyncSession,
    user: User,
    outgoing: Transaction,
    data: TransactionUpdate,
    shared: dict[str, object],
) -> None:
    incoming = await repository.get_transfer_partner(session, outgoing)
    if data.account_id is not None or data.to_account_id is not None:
        source = await _own_account(session, user, data.account_id or outgoing.account_id)
        destination = await _own_account(session, user, data.to_account_id or incoming.account_id)
        _check_transfer_accounts(source, destination)
        outgoing.account_id, incoming.account_id = source.id, destination.id
        outgoing.currency = incoming.currency = source.currency
    for row in (outgoing, incoming):
        for field, value in shared.items():
            setattr(row, field, value)


async def delete_transaction(
    session: AsyncSession, user: User, store: ReceiptStore, transaction_id: uuid.UUID
) -> None:
    entry = (await _get_or_404(session, user, transaction_id)).entry
    await delete_entry(session, entry, store)


async def delete_entry(session: AsyncSession, entry: Transaction, store: ReceiptStore) -> None:
    """Delete a transaction (both rows of a transfer) together with its household split and its
    receipts."""
    await transaction_sync.remove_split(session, entry)
    await repository.delete_entry(session, entry, store)


async def post_occurrence(
    session: AsyncSession,
    payment: RecurringPayment,
    *,
    occurrence_date: date,
    occurred_on: date,
    amount_minor: int,
) -> TransactionView:
    """Record one occurrence of a recurring payment as a transaction.

    The payment's account and category belong to its user (checked when it was saved), so no
    ownership check is repeated here. Raises `OccurrenceAlreadyPostedError` for a duplicate."""
    entry = Transaction(
        user_id=payment.user_id,
        account_id=payment.account_id,
        category_id=payment.category_id,
        type=_CATEGORY_ENTRY_TYPES[TransactionType(payment.type.value)],
        amount_minor=amount_minor,
        currency=payment.currency,
        occurred_on=occurred_on,
        payee=payment.payee,
        note=None,
        recurring_payment_id=payment.id,
        occurrence_date=occurrence_date,
    )
    try:
        await repository.add_occurrence_entry(session, entry)
    except DuplicateOccurrenceError as exc:
        raise OccurrenceAlreadyPostedError from exc
    view = await repository.get_transaction(session, payment.user_id, entry.id)
    assert view is not None  # just inserted in this transaction
    return view
