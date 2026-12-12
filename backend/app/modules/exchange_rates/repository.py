"""Stored exchange rates, and the SQL that converts amounts with them.

Rates are the same for everyone, so unlike other repositories these queries have no user. The
rate of a day is the latest one on or before it, which covers weekends and public holidays.
"""

from collections.abc import Collection
from dataclasses import asdict
from datetime import date
from decimal import Decimal
from itertools import batched

from sqlalchemy import BigInteger, ColumnElement, case, cast, func, literal, select
from sqlalchemy.dialects.postgresql import distinct_on, insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.exchange import RATE_CURRENCY
from app.domain.money import CURRENCY_EXPONENTS
from app.models import ExchangeRate, Transaction
from app.modules.exchange_rates.evds import DailyRate

#: Postgres accepts at most 32767 values per statement.
_ROWS_PER_INSERT = 1000


async def add_rates(session: AsyncSession, rates: Collection[DailyRate]) -> None:
    """Store rates. A day that is already stored keeps its rate."""
    for batch in batched(rates, _ROWS_PER_INSERT):
        await session.execute(
            insert(ExchangeRate)
            .values([asdict(rate) for rate in batch])
            .on_conflict_do_nothing(index_elements=[ExchangeRate.currency, ExchangeRate.rate_date])
        )


async def stored_range(session: AsyncSession) -> tuple[date, date] | None:
    """The first and last day with a rate."""
    statement = select(func.min(ExchangeRate.rate_date), func.max(ExchangeRate.rate_date))
    first, last = (await session.execute(statement)).one()
    return None if first is None or last is None else (first, last)


async def earliest_transaction_date(session: AsyncSession) -> date | None:
    """Of **every** user: it decides how far back rates are needed."""
    return await session.scalar(select(func.min(Transaction.occurred_on)))


async def latest_rate_date(session: AsyncSession, day: date) -> date | None:
    """The day of the newest rate that applies on `day`."""
    statement = select(func.max(ExchangeRate.rate_date)).where(ExchangeRate.rate_date <= day)
    return await session.scalar(statement)


async def rates_on(
    session: AsyncSession, currencies: Collection[str], day: date
) -> dict[str, Decimal]:
    """Each currency's rate on `day`; currencies without one are left out."""
    statement = (
        select(ExchangeRate.currency, ExchangeRate.lira_per_unit)
        .ext(distinct_on(ExchangeRate.currency))
        .where(ExchangeRate.currency.in_(currencies), ExchangeRate.rate_date <= day)
        .order_by(ExchangeRate.currency, ExchangeRate.rate_date.desc())
    )
    rates = {row.currency: row.lira_per_unit for row in await session.execute(statement)}
    if RATE_CURRENCY in currencies:
        rates[RATE_CURRENCY] = Decimal(1)
    return rates


def _rate(currency: ColumnElement[str], day: ColumnElement[date]) -> ColumnElement[Decimal]:
    stored = (
        select(ExchangeRate.lira_per_unit)
        .where(ExchangeRate.currency == currency, ExchangeRate.rate_date <= day)
        .order_by(ExchangeRate.rate_date.desc())
        .limit(1)
        .scalar_subquery()
    )
    return case((currency == RATE_CURRENCY, literal(Decimal(1))), else_=stored)


def _minor_per_unit(currency: ColumnElement[str]) -> ColumnElement[Decimal]:
    factors = {code: Decimal(10**exponent) for code, exponent in CURRENCY_EXPONENTS.items()}
    return case(factors, value=currency)


def converted(
    amount_minor: ColumnElement[int],
    source: ColumnElement[str],
    target: str,
    day: ColumnElement[date],
) -> ColumnElement[int]:
    """SQL twin of `convert_minor()` with the rate of `day`; NULL if a rate is missing."""
    target_code = literal(target)
    value = func.round(
        amount_minor
        * _rate(source, day)
        * _minor_per_unit(target_code)
        / (_rate(target_code, day) * _minor_per_unit(source))
    )
    return case(
        (source == target, amount_minor),
        (amount_minor == 0, literal(0)),
        else_=cast(value, BigInteger),
    )
