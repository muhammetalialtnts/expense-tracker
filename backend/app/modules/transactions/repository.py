"""Database access for transactions. Every query is scoped to one user.

A transfer is two rows sharing `transfer_group_id`. Queries return the TRANSFER_OUT row as "the"
transfer and join its TRANSFER_IN partner to learn the destination account.
"""

import uuid
from collections.abc import Collection, Sequence
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import (
    BigInteger,
    ColumnElement,
    Select,
    case,
    cast,
    delete,
    exists,
    func,
    or_,
    select,
    update,
)
from sqlalchemy.dialects.postgresql import aggregate_order_by, distinct_on
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import QueryableAttribute, aliased

from app.models import Account, Category, EntryType, Tag, Transaction, TransactionTag
from app.models.transaction import INFLOW_TYPES
from app.modules.receipts.cleanup import discard_receipts_of_transactions
from app.modules.receipts.storage import ReceiptStore
from app.modules.transactions.schemas import TransactionFilters, TransactionSort, TransactionType

_partner = aliased(Transaction, name="partner")

_API_TYPE_TO_ENTRY = {
    TransactionType.EXPENSE: EntryType.EXPENSE,
    TransactionType.INCOME: EntryType.INCOME,
    TransactionType.TRANSFER: EntryType.TRANSFER_OUT,
    TransactionType.REPAYMENT: EntryType.REPAYMENT,
}

# Any: the sort keys are date, int and datetime columns; ORDER BY doesn't care which.
_SORT_COLUMNS: dict[TransactionSort, ColumnElement[Any]] = {
    TransactionSort.OCCURRED_ON_DESC: Transaction.occurred_on.desc(),
    TransactionSort.OCCURRED_ON: Transaction.occurred_on.asc(),
    TransactionSort.AMOUNT_DESC: Transaction.amount_minor.desc(),
    TransactionSort.AMOUNT: Transaction.amount_minor.asc(),
    TransactionSort.CREATED_AT_DESC: Transaction.created_at.desc(),
    TransactionSort.CREATED_AT: Transaction.created_at.asc(),
}


@dataclass(frozen=True)
class TransactionView:
    entry: Transaction
    to_account_id: uuid.UUID | None
    tags: Sequence[Tag] = field(default=())
    # Filled in by the service, with one query for a whole page.
    receipt_count: int = 0


def signed_amount() -> ColumnElement[int]:
    """SQL for one row's effect on its account: positive for inflows, negative for outflows."""
    return case(
        (Transaction.type.in_(INFLOW_TYPES), Transaction.amount_minor),
        else_=-Transaction.amount_minor,
    )


def signed_amount_sum(account_id: QueryableAttribute[uuid.UUID]) -> ColumnElement[int]:
    """SQL for the net effect of all transactions on an account (inflows minus outflows)."""
    total = (
        select(func.coalesce(func.sum(signed_amount()), 0))
        .where(Transaction.account_id == account_id)
        .scalar_subquery()
    )
    # SUM(bigint) is numeric in Postgres; amounts are bounded, so bigint is safe.
    return cast(total, BigInteger)


def _views(user_id: uuid.UUID) -> Select[Transaction, uuid.UUID | None]:
    """Everything but the incoming half of transfers, each with the transfer destination."""
    return (
        select(Transaction, _partner.account_id)
        .outerjoin(
            _partner,
            (_partner.transfer_group_id == Transaction.transfer_group_id)
            & (_partner.type == EntryType.TRANSFER_IN),
        )
        .where(Transaction.user_id == user_id, Transaction.type != EntryType.TRANSFER_IN)
    )


@dataclass(frozen=True)
class MatchSummary:
    """How many transactions of one type and currency matched, and what they add up to."""

    type: EntryType
    currency: str
    count: int
    total_minor: int


def _escape_like(text: str) -> str:
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _filter_conditions(filters: TransactionFilters) -> list[ColumnElement[bool]]:
    conditions: list[ColumnElement[bool]] = []
    if filters.date_from is not None:
        conditions.append(Transaction.occurred_on >= filters.date_from)
    if filters.date_to is not None:
        conditions.append(Transaction.occurred_on <= filters.date_to)
    if filters.account_id is not None:
        conditions.append(
            or_(
                Transaction.account_id == filters.account_id,
                _partner.account_id == filters.account_id,
            )
        )
    if filters.category_id is not None:
        subcategories = select(Category.id).where(Category.parent_id == filters.category_id)
        conditions.append(
            or_(
                Transaction.category_id == filters.category_id,
                Transaction.category_id.in_(subcategories),
            )
        )
    if filters.type is not None:
        conditions.append(Transaction.type == _API_TYPE_TO_ENTRY[filters.type])
    if filters.tag_id is not None:
        # EXISTS, not a join: a transaction with several matching rows must still appear once.
        conditions.append(
            exists().where(
                TransactionTag.transaction_id == Transaction.id,
                TransactionTag.tag_id == filters.tag_id,
            )
        )
    if filters.q:
        pattern = f"%{_escape_like(filters.q)}%"
        conditions.append(
            or_(
                Transaction.payee.ilike(pattern, escape="\\"),
                Transaction.note.ilike(pattern, escape="\\"),
            )
        )
    return conditions


async def list_transactions(
    session: AsyncSession,
    user_id: uuid.UUID,
    filters: TransactionFilters,
    *,
    limit: int,
    offset: int,
) -> tuple[list[TransactionView], int]:
    query = _views(user_id).where(*_filter_conditions(filters))
    total = (await session.execute(select(func.count()).select_from(query.subquery()))).scalar_one()
    rows = await session.execute(
        query.order_by(_SORT_COLUMNS[filters.sort], Transaction.created_at.desc(), Transaction.id)
        .limit(limit)
        .offset(offset)
    )
    found = rows.all()
    tags = await _tags_by_transaction(session, [entry.id for entry, _ in found])
    return [TransactionView(entry, to_id, tags.get(entry.id, ())) for entry, to_id in found], total


async def summarize_matches(
    session: AsyncSession, user_id: uuid.UUID, filters: TransactionFilters
) -> list[MatchSummary]:
    """Count and sum of every transaction the filters match, per type and currency: amounts of
    different types or currencies are never added together."""
    total = func.sum(Transaction.amount_minor)
    query = (
        _views(user_id)
        .with_only_columns(
            Transaction.type,
            Transaction.currency,
            func.count(),
            # SUM(bigint) is numeric in Postgres; amounts are bounded, so bigint is safe.
            cast(total, BigInteger),
            maintain_column_froms=True,
        )
        .where(*_filter_conditions(filters))
        .group_by(Transaction.type, Transaction.currency)
        .order_by(Transaction.type, Transaction.currency)
    )
    return [MatchSummary(*row) for row in await session.execute(query)]


async def _tags_by_transaction(
    session: AsyncSession, transaction_ids: Collection[uuid.UUID]
) -> dict[uuid.UUID, list[Tag]]:
    """The tags of many transactions in one query, each list sorted by name."""
    if not transaction_ids:
        return {}
    rows = await session.execute(
        select(TransactionTag.transaction_id, Tag)
        .join(Tag, Tag.id == TransactionTag.tag_id)
        .where(TransactionTag.transaction_id.in_(transaction_ids))
        .order_by(Tag.name_key, Tag.id)
    )
    tags: dict[uuid.UUID, list[Tag]] = {}
    for transaction_id, tag in rows:
        tags.setdefault(transaction_id, []).append(tag)
    return tags


@dataclass(frozen=True)
class ExportRow:
    """A transaction with the names a spreadsheet needs instead of ids."""

    entry: Transaction
    account_name: str
    to_account_name: str | None
    category_name: str | None
    parent_category_name: str | None
    tag_names: Sequence[str] = field(default=())


_source_account = aliased(Account, name="source_account")
_destination_account = aliased(Account, name="destination_account")
_category = aliased(Category, name="row_category")
_parent_category = aliased(Category, name="parent_category")


async def list_export_rows(
    session: AsyncSession, user_id: uuid.UUID, filters: TransactionFilters
) -> list[ExportRow]:
    """Every matching transaction, in the list's order, joined with account and category names."""
    # One value per row (NULL without tags), so the filter and the row count stay untouched.
    tag_names = (
        select(func.array_agg(aggregate_order_by(Tag.name, Tag.name_key, Tag.id)))
        .select_from(TransactionTag)
        .join(Tag, Tag.id == TransactionTag.tag_id)
        .where(TransactionTag.transaction_id == Transaction.id)
        .scalar_subquery()
    )
    query = (
        _views(user_id)
        .add_columns(
            _source_account.name,
            _destination_account.name,
            _category.name,
            _parent_category.name,
            tag_names,
        )
        .join(_source_account, _source_account.id == Transaction.account_id)
        .outerjoin(_destination_account, _destination_account.id == _partner.account_id)
        .outerjoin(_category, _category.id == Transaction.category_id)
        .outerjoin(_parent_category, _parent_category.id == _category.parent_id)
        .where(*_filter_conditions(filters))
        .order_by(_SORT_COLUMNS[filters.sort], Transaction.created_at.desc(), Transaction.id)
    )
    rows = await session.execute(query)
    return [
        ExportRow(entry, account, to_account, category, parent, names or ())
        for entry, _, account, to_account, category, parent, names in rows
    ]


async def get_transaction(
    session: AsyncSession, user_id: uuid.UUID, transaction_id: uuid.UUID
) -> TransactionView | None:
    row = (
        await session.execute(_views(user_id).where(Transaction.id == transaction_id))
    ).one_or_none()
    if row is None:
        return None
    entry, to_account_id = row
    tags = await _tags_by_transaction(session, [entry.id])
    return TransactionView(entry, to_account_id, tags.get(entry.id, ()))


async def get_transfer_partner(session: AsyncSession, entry: Transaction) -> Transaction:
    """The TRANSFER_IN row paired with a TRANSFER_OUT row."""
    return (
        await session.scalars(
            select(Transaction).where(
                Transaction.transfer_group_id == entry.transfer_group_id,
                Transaction.type == EntryType.TRANSFER_IN,
            )
        )
    ).one()


async def add_entries(session: AsyncSession, *entries: Transaction) -> None:
    session.add_all(entries)
    await session.flush()


OCCURRENCE_UNIQUE_CONSTRAINT = "uq_transactions_recurring_payment_id_occurrence_date"


class DuplicateOccurrenceError(Exception):
    """The recurring payment's occurrence already has a transaction."""


async def add_occurrence_entry(session: AsyncSession, entry: Transaction) -> None:
    """Insert a transaction that pays a recurring occurrence, at most once per occurrence."""
    try:
        # A savepoint, so a duplicate (e.g. two clicks, or the job racing a manual payment)
        # doesn't abort the request's whole transaction.
        async with session.begin_nested():
            session.add(entry)
    except IntegrityError as exc:
        if OCCURRENCE_UNIQUE_CONSTRAINT in str(exc.orig):
            raise DuplicateOccurrenceError from exc
        raise


async def latest_occurrence_entries(
    session: AsyncSession, user_id: uuid.UUID, payment_ids: Collection[uuid.UUID]
) -> list[Transaction]:
    """For each recurring payment, the transaction that paid its latest occurrence (if any)."""
    statement = (
        select(Transaction)
        .where(
            Transaction.user_id == user_id,
            Transaction.recurring_payment_id.in_(payment_ids),
        )
        .ext(distinct_on(Transaction.recurring_payment_id))
        .order_by(Transaction.recurring_payment_id, Transaction.occurrence_date.desc())
    )
    return list((await session.scalars(statement)).all())


async def delete_entry(session: AsyncSession, entry: Transaction, store: ReceiptStore) -> None:
    """Delete a transaction; for a transfer, both rows go together. The receipts go with it and
    their files are removed once the request's transaction commits."""
    if entry.transfer_group_id is None:
        affected_ids = [entry.id]
    else:
        affected_ids = list(
            await session.scalars(
                select(Transaction.id).where(
                    Transaction.transfer_group_id == entry.transfer_group_id
                )
            )
        )
    await discard_receipts_of_transactions(session, store, affected_ids)
    if entry.transfer_group_id is None:
        await session.delete(entry)
    else:
        await session.execute(
            delete(Transaction).where(Transaction.transfer_group_id == entry.transfer_group_id)
        )
    await session.flush()


async def account_has_transactions(session: AsyncSession, account_id: uuid.UUID) -> bool:
    statement = select(exists().where(Transaction.account_id == account_id))
    return bool((await session.execute(statement)).scalar_one())


async def category_has_transactions(session: AsyncSession, category_id: uuid.UUID) -> bool:
    statement = select(exists().where(Transaction.category_id == category_id))
    return bool((await session.execute(statement)).scalar_one())


async def move_category_transactions(
    session: AsyncSession, from_category_id: uuid.UUID, to_category_id: uuid.UUID
) -> None:
    await session.execute(
        update(Transaction)
        .where(Transaction.category_id == from_category_id)
        .values(category_id=to_category_id, updated_at=func.now())
    )
