"""Aggregations for statistics. Every query is scoped to one user and one currency.

All sums happen in SQL. Income and expense come from `income`/`expense` rows only, so transfers
never count; balances use every row (transfers included) through `signed_amount()`.
`occurred_on` is a calendar date in the user's sense, so periods are plain date ranges and the
buckets need no timezone conversion.
"""

import uuid
from dataclasses import dataclass
from datetime import date, timedelta

from sqlalchemy import (
    BigInteger,
    ColumnElement,
    Date,
    DateTime,
    Select,
    cast,
    func,
    literal,
    literal_column,
    or_,
    select,
)
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.stats import Period
from app.models import Account, Category, CategoryKind, EntryType, Transaction
from app.modules.stats.schemas import StatsInterval
from app.modules.transactions.repository import signed_amount

# Inlined into the SQL, never user text: the keys are a closed enum.
_TRUNC_UNIT: dict[StatsInterval, ColumnElement[str]] = {
    StatsInterval.DAY: literal_column("'day'"),
    StatsInterval.WEEK: literal_column("'week'"),
    StatsInterval.MONTH: literal_column("'month'"),
}
_STEP: dict[StatsInterval, ColumnElement[timedelta]] = {
    StatsInterval.DAY: literal_column("interval '1 day'"),
    StatsInterval.WEEK: literal_column("interval '1 week'"),
    StatsInterval.MONTH: literal_column("interval '1 month'"),
}
_KIND_TO_ENTRY = {CategoryKind.EXPENSE: EntryType.EXPENSE, CategoryKind.INCOME: EntryType.INCOME}


@dataclass(frozen=True)
class Totals:
    income_minor: int
    expense_minor: int


@dataclass(frozen=True)
class CategoryTotalRow:
    category_id: uuid.UUID
    name: str
    color: str
    icon: str
    total_minor: int


@dataclass(frozen=True)
class BucketTotals:
    period_start: date
    income_minor: int
    expense_minor: int


@dataclass(frozen=True)
class BalancePoint:
    day: date
    balance_minor: int


def _timestamp(day: date) -> ColumnElement[date]:
    # A plain timestamp, so date_trunc and generate_series never depend on the session timezone.
    return cast(literal(day, Date), DateTime)


def _sum_of(entry_type: EntryType, *conditions: ColumnElement[bool]) -> ColumnElement[int]:
    total = func.sum(Transaction.amount_minor).filter(Transaction.type == entry_type, *conditions)
    # SUM(bigint) is numeric in Postgres; amounts are bounded, so bigint is safe.
    return cast(func.coalesce(total, 0), BigInteger)


def _in_period(period: Period) -> ColumnElement[bool]:
    return Transaction.occurred_on.between(period.start, period.end)


def _income_and_expense(user_id: uuid.UUID, currency: str) -> list[ColumnElement[bool]]:
    return [
        Transaction.user_id == user_id,
        Transaction.currency == currency,
        Transaction.type.in_((EntryType.INCOME, EntryType.EXPENSE)),
    ]


async def period_totals(
    session: AsyncSession, user_id: uuid.UUID, currency: str, current: Period, previous: Period
) -> tuple[Totals, Totals]:
    """Income and expense of two periods in one scan."""
    statement = select(
        _sum_of(EntryType.INCOME, _in_period(current)),
        _sum_of(EntryType.EXPENSE, _in_period(current)),
        _sum_of(EntryType.INCOME, _in_period(previous)),
        _sum_of(EntryType.EXPENSE, _in_period(previous)),
    ).where(*_income_and_expense(user_id, currency), or_(_in_period(current), _in_period(previous)))
    income, expense, previous_income, previous_expense = (await session.execute(statement)).one()
    return Totals(income, expense), Totals(previous_income, previous_expense)


async def category_totals(
    session: AsyncSession, user_id: uuid.UUID, currency: str, period: Period, kind: CategoryKind
) -> list[CategoryTotalRow]:
    """Totals per top-level category (subcategories roll up into their parent), largest first."""
    top_level_id = func.coalesce(Category.parent_id, Category.id)
    totals = (
        select(
            top_level_id.label("category_id"),
            func.sum(Transaction.amount_minor).label("total_minor"),
        )
        .join(Category, Category.id == Transaction.category_id)
        .where(
            Transaction.user_id == user_id,
            Transaction.currency == currency,
            Transaction.type == _KIND_TO_ENTRY[kind],
            _in_period(period),
        )
        .group_by(top_level_id)
        .subquery()
    )
    rows = await session.execute(
        select(
            Category.id,
            Category.name,
            Category.color,
            Category.icon,
            cast(totals.c.total_minor, BigInteger),
        )
        .join(totals, totals.c.category_id == Category.id)
        .where(Category.user_id == user_id)
        .order_by(totals.c.total_minor.desc(), func.lower(Category.name), Category.id)
    )
    return [CategoryTotalRow(*row) for row in rows]


def _buckets(period: Period, interval: StatsInterval) -> Select[date]:
    """Every bucket start from the one containing `period.start` up to `period.end`."""
    series = func.generate_series(
        func.date_trunc(_TRUNC_UNIT[interval], _timestamp(period.start)),
        _timestamp(period.end),
        _STEP[interval],
    )
    return select(cast(series, Date).label("period_start"))


async def timeseries(
    session: AsyncSession,
    user_id: uuid.UUID,
    currency: str,
    period: Period,
    interval: StatsInterval,
) -> list[BucketTotals]:
    """Income and expense per bucket, with empty buckets as zeros."""
    bucket_of = cast(
        func.date_trunc(_TRUNC_UNIT[interval], cast(Transaction.occurred_on, DateTime)), Date
    )
    sums = (
        select(
            bucket_of.label("period_start"),
            _sum_of(EntryType.INCOME).label("income_minor"),
            _sum_of(EntryType.EXPENSE).label("expense_minor"),
        )
        .where(*_income_and_expense(user_id, currency), _in_period(period))
        .group_by(bucket_of)
        .subquery()
    )
    buckets = _buckets(period, interval).subquery()
    rows = await session.execute(
        select(
            buckets.c.period_start,
            func.coalesce(sums.c.income_minor, 0),
            func.coalesce(sums.c.expense_minor, 0),
        )
        .outerjoin(sums, sums.c.period_start == buckets.c.period_start)
        .order_by(buckets.c.period_start)
    )
    return [BucketTotals(*row) for row in rows]


async def balance_history(
    session: AsyncSession,
    user_id: uuid.UUID,
    period: Period,
    *,
    currency: str,
    account_id: uuid.UUID | None,
) -> list[BalancePoint]:
    """End-of-day balance for each day: opening balances plus every transaction up to that day,
    for one account or for all of the user's accounts in `currency`."""
    accounts = select(Account.id).where(
        Account.user_id == user_id,
        Account.currency == currency,
        *([Account.id == account_id] if account_id is not None else []),
    )
    opening = (
        select(func.coalesce(func.sum(Account.opening_balance_minor), 0))
        .where(Account.id.in_(accounts))
        .scalar_subquery()
    )
    before = (
        select(func.coalesce(func.sum(signed_amount()), 0))
        .where(Transaction.account_id.in_(accounts), Transaction.occurred_on < period.start)
        .scalar_subquery()
    )
    daily = (
        select(Transaction.occurred_on.label("day"), func.sum(signed_amount()).label("net"))
        .where(Transaction.account_id.in_(accounts), _in_period(period))
        .group_by(Transaction.occurred_on)
        .subquery()
    )
    days = _buckets(period, StatsInterval.DAY).subquery()
    running = func.sum(func.coalesce(daily.c.net, 0)).over(order_by=days.c.period_start)
    rows = await session.execute(
        select(days.c.period_start, cast(opening + before + running, BigInteger))
        .outerjoin(daily, daily.c.day == days.c.period_start)
        .order_by(days.c.period_start)
    )
    return [BalancePoint(*row) for row in rows]


async def account_currency(
    session: AsyncSession, user_id: uuid.UUID, account_id: uuid.UUID
) -> str | None:
    statement = select(Account.currency).where(Account.id == account_id, Account.user_id == user_id)
    return (await session.execute(statement)).scalar_one_or_none()
