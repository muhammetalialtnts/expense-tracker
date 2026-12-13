"""Puts a household payment into an account of one of the two people, as a transaction of theirs.

Who paid gets an expense: their share of what someone else bought. Who received gets a repayment,
which raises the balance without being income. Nobody can do this for the other person."""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import EntryType, HouseholdSettlement, Transaction, User
from app.modules.accounts import repository as accounts
from app.modules.categories import repository as categories
from app.modules.households import repository
from app.modules.households.errors import (
    InvalidSettlementError,
    NotYourSettlementError,
    SettlementAlreadyAddedError,
    SettlementInAccountError,
)
from app.modules.households.expense_schemas import SettlementAccount
from app.modules.receipts.storage import ReceiptStore
from app.modules.transactions import repository as transactions
from app.modules.transactions import service as transactions_service


async def add_to_account(
    session: AsyncSession,
    user: User,
    member_id: uuid.UUID,
    settlement: HouseholdSettlement,
    data: SettlementAccount,
) -> None:
    """Call with the household locked, so the same payment can't be added twice at once."""
    if member_id not in (settlement.from_member_id, settlement.to_member_id):
        raise NotYourSettlementError("You can only add a payment you are part of")
    if transaction_id_of(settlement, member_id) is not None:
        raise SettlementAlreadyAddedError
    paid = member_id == settlement.from_member_id
    await _check_account(session, user, settlement, data.account_id)
    await _check_category(session, user, data.category_id, is_expense=paid)

    other_id = settlement.to_member_id if paid else settlement.from_member_id
    other = await repository.get_member(session, settlement.household_id, other_id)
    entry = Transaction(
        user_id=user.id,
        account_id=data.account_id,
        category_id=data.category_id,
        type=EntryType.EXPENSE if paid else EntryType.REPAYMENT,
        amount_minor=settlement.amount_minor,
        currency=settlement.currency,
        occurred_on=settlement.occurred_on,
        payee=other.display_name if other is not None else None,
    )
    await transactions.add_entries(session, entry)
    if paid:
        settlement.from_transaction_id = entry.id
    else:
        settlement.to_transaction_id = entry.id
    await session.flush()


def transaction_id_of(settlement: HouseholdSettlement, member_id: uuid.UUID) -> uuid.UUID | None:
    """The member's own transaction for this payment, if they have one."""
    if member_id == settlement.from_member_id:
        return settlement.from_transaction_id
    if member_id == settlement.to_member_id:
        return settlement.to_transaction_id
    return None


async def remove_from_account(
    session: AsyncSession,
    user: User,
    member_id: uuid.UUID,
    settlement: HouseholdSettlement,
    store: ReceiptStore,
) -> None:
    """Before a payment is deleted: the member's own transaction goes too. Refused while the other
    person still has one, because nobody may change someone else's account."""
    other_id = (
        settlement.to_member_id
        if member_id == settlement.from_member_id
        else settlement.from_member_id
    )
    if transaction_id_of(settlement, other_id) is not None:
        raise SettlementInAccountError
    own_id = transaction_id_of(settlement, member_id)
    if own_id is not None:
        await transactions_service.delete_transaction(session, user, store, own_id)


async def _check_account(
    session: AsyncSession, user: User, settlement: HouseholdSettlement, account_id: uuid.UUID
) -> None:
    found = await accounts.get_account(session, user.id, account_id)
    if found is None:
        raise InvalidSettlementError("The account does not exist")
    if found.account.currency != settlement.currency:
        raise InvalidSettlementError("The account must have the same currency as the payment")


async def _check_category(
    session: AsyncSession, user: User, category_id: uuid.UUID | None, *, is_expense: bool
) -> None:
    if not is_expense:
        if category_id is not None:
            raise InvalidSettlementError("Money paid back to you has no category")
        return
    if category_id is None:
        raise InvalidSettlementError("Choose a category for what you paid")
    category = await categories.get_category(session, user.id, category_id)
    if category is None or category.kind.value != EntryType.EXPENSE.value:
        raise InvalidSettlementError("The category must be one of your expense categories")
