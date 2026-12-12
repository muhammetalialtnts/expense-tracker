"""Aggregations for statistics. Every query is scoped to one user and gives one currency.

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
from app.modules.exchange_rates.repository import converted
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


@dataclass(frozen=True)
class Amounts:
    """Which transactions count: those in `currency`, or with `convert` those in every currency,
    converted at the rate of their own day. Ones without a rate are left out."""

    currency: str
    convert: bool = False

    @property
    def minor(self) -> ColumnElement[int]:
        amount = Transaction.amount_minor.expression
        if not self.convert:
            return amount
        return converted(
            amount,
            Transaction.currency.expression,
            self.currency,
            Transaction.occurred_on.expression,
        )

    @property
    def conditions(self) -> list[ColumnElement[bool]]:
        return [] if self.convert else [Transaction.currency == self.currency]


def _sum_of(
    amounts: Amounts, entry_type: EntryType, *conditions: ColumnElement[bool]
) -> ColumnElement[int]:
    total = func.sum(amounts.minor).filter(Transaction.type == entry_type, *conditions)
    # SUM(bigint) is numeric in Postgres; amounts are bounded, so bigint is safe.
    return cast(func.coalesce(total, 0), BigInteger)


def _in_period(period: Period) -> ColumnElement[bool]:
    return Transaction.occurred_on.between(period.start, period.end)


def _income_and_expense(user_id: uuid.UUID, amounts: Amounts) -> list[ColumnElement[bool]]:
    return [
        Transaction.user_id == user_id,
        *amounts.conditions,
        Transaction.type.in_((EntryType.INCOME, EntryType.EXPENSE)),
    ]


async def period_totals(
    session: AsyncSession, user_id: uuid.UUID, amounts: Amounts, current: Period, previous: Period
) -> tuple[Totals, Totals]:
    """Income and expense of two periods in one scan."""
    statement = select(
        _sum_of(amounts, EntryType.INCOME, _in_period(current)),
        _sum_of(amounts, EntryType.EXPENSE, _in_period(current)),
        _sum_of(amounts, EntryType.INCOME, _in_period(previous)),
        _sum_of(amounts, EntryType.EXPENSE, _in_period(previous)),
    ).where(*_income_and_expense(user_id, amounts), or_(_in_period(current), _in_period(previous)))
    income, expense, previous_income, previous_expense = (await session.execute(statement)).one()
    return Totals(income, expense), Totals(previous_income, previous_expense)


async def category_totals(
    session: AsyncSession, user_id: uuid.UUID, amounts: Amounts, period: Period, kind: CategoryKind
) -> list[CategoryTotalRow]:
    """Totals per top-level category (subcategories roll up into their parent), largest first."""
    top_level_id = func.coalesce(Category.parent_id, Category.id)
    total = func.sum(amounts.minor)
    totals = (
        select(
            top_level_id.label("category_id"),
            total.label("total_minor"),
        )
        .join(Category, Category.id == Transaction.category_id)
        .where(
            Transaction.user_id == user_id,
            *amounts.conditions,
            Transaction.type == _KIND_TO_ENTRY[kind],
            _in_period(period),
        )
        .group_by(top_level_id)
        # Nothing is left of a category if none of its amounts could be converted.
        .having(total > 0)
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
    amounts: Amounts,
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
            _sum_of(amounts, EntryType.INCOME).label("income_minor"),
            _sum_of(amounts, EntryType.EXPENSE).label("expense_minor"),
        )
        .where(*_income_and_expense(user_id, amounts), _in_period(period))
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


def _balance_history(
    user_id: uuid.UUID, period: Period, *, currency: str, account_id: uuid.UUID | None
) -> Select[date, int]:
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
    balance = cast(opening + before + running, BigInteger).label("balance_minor")
    return (
        select(days.c.period_start, balance)
        .outerjoin(daily, daily.c.day == days.c.period_start)
        .order_by(days.c.period_start)
    )


async def balance_history(
    session: AsyncSession,
    user_id: uuid.UUID,
    period: Period,
    *,
    currency: str,
    account_id: uuid.UUID | None,
) -> list[BalancePoint]:
    rows = await session.execute(
        _balance_history(user_id, period, currency=currency, account_id=account_id)
    )
    return [BalancePoint(*row) for row in rows]


async def converted_balance_history(
    session: AsyncSession, user_id: uuid.UUID, period: Period, *, source: str, target: str
) -> list[int | None]:
    """The balance of all accounts in `source` for each day, in `target` at that day's rate.

    Unlike income and expense, a balance is worth a different amount every day. `None` where there
    is no rate."""
    days = _balance_history(user_id, period, currency=source, account_id=None).subquery()
    statement = select(
        converted(days.c.balance_minor, literal(source), target, days.c.period_start)
    ).order_by(days.c.period_start)
    return list((await session.execute(statement)).scalars())


async def account_currencies(session: AsyncSession, user_id: uuid.UUID) -> list[str]:
    statement = select(Account.currency).where(Account.user_id == user_id).distinct()
    return sorted((await session.execute(statement)).scalars())


async def unconverted_currencies(
    session: AsyncSession, user_id: uuid.UUID, amounts: Amounts, start: date, end: date
) -> list[str]:
    """Currencies of the income and expenses that were left out for want of a rate."""
    statement = (
        select(Transaction.currency)
        .where(
            *_income_and_expense(user_id, amounts),
            Transaction.occurred_on.between(start, end),
            amounts.minor.is_(None),
        )
        .distinct()
    )
    return sorted((await session.execute(statement)).scalars())


async def account_currency(
    session: AsyncSession, user_id: uuid.UUID, account_id: uuid.UUID
) -> str | None:
    statement = select(Account.currency).where(Account.id == account_id, Account.user_id == user_id)
    return (await session.execute(statement)).scalar_one_or_none()
