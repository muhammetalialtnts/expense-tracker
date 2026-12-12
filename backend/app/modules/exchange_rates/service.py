"""Keeps the stored exchange rates complete, and reads the newest ones."""

from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.clock import Clock
from app.domain.dates import parse_timezone, today_in
from app.domain.exchange import RATE_CURRENCY, cross_rate
from app.models import User
from app.modules.exchange_rates import repository
from app.modules.exchange_rates.evds import UNITS_PER_RATE, DailyRate

type RateFetcher = Callable[[date, date], Awaitable[Sequence[DailyRate]]]

#: The current lira exists since this day, and EVDS quotes these series in it.
FIRST_RATE_DAY = date(2005, 1, 1)
#: Start this much before the first transaction, so that a long holiday still has a rate before it.
MARGIN = timedelta(days=15)
ONE_DAY = timedelta(days=1)
#: These come first when rates are listed, the rest follow alphabetically.
MAIN_CURRENCIES = ("USD", "EUR", "GBP", RATE_CURRENCY)


@dataclass(frozen=True)
class Conversion:
    rate_date: date | None
    missing_currencies: list[str]


@dataclass(frozen=True)
class LatestRates:
    rate_date: date | None
    rates: dict[str, Decimal]


def missing_ranges(
    stored: tuple[date, date] | None, *, earliest_needed: date, today: date
) -> list[tuple[date, date]]:
    """The days to fetch: from before the first transaction through today, minus what is stored."""
    start = max(min(earliest_needed, today) - MARGIN, FIRST_RATE_DAY)
    if stored is None:
        return [(start, today)]
    first, last = stored
    ranges = []
    if first > start + MARGIN:
        ranges.append((start, first - ONE_DAY))
    if last < today:
        ranges.append((last + ONE_DAY, today))
    return ranges


async def update_rates(
    session_factory: async_sessionmaker[AsyncSession], fetch: RateFetcher, today: date
) -> int:
    """Fetch and store the missing rates; returns how many were fetched.

    No transaction is open while waiting for the rate source. Storing is idempotent, so it does no
    harm if two processes do this at once."""
    async with session_factory() as session, session.begin():
        stored = await repository.stored_range(session)
        earliest = await repository.earliest_transaction_date(session)
    fetched = 0
    for start, end in missing_ranges(stored, earliest_needed=earliest or today, today=today):
        rates = await fetch(start, end)
        async with session_factory() as session, session.begin():
            await repository.add_rates(session, rates)
        fetched += len(rates)
    return fetched


async def latest_rates(session: AsyncSession, user: User, clock: Clock) -> LatestRates:
    """What one unit of every other currency costs in the user's default currency."""
    today = today_in(parse_timezone(user.timezone), clock.now())
    ordered = dict.fromkeys((*MAIN_CURRENCIES, *sorted(UNITS_PER_RATE)))
    lira_rates = await repository.rates_on(session, ordered.keys(), today)
    rate_date = await repository.latest_rate_date(session, today)
    base_rate = lira_rates.get(user.default_currency)
    if base_rate is None or rate_date is None:
        return LatestRates(rate_date=None, rates={})
    return LatestRates(
        rate_date=rate_date,
        rates={
            currency: cross_rate(lira_rates[currency], base_rate)
            for currency in ordered
            if currency in lira_rates and currency != user.default_currency
        },
    )
