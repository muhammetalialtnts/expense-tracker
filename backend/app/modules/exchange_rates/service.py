"""Keeps the stored exchange rates complete."""

from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass
from datetime import date, timedelta

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.modules.exchange_rates import repository
from app.modules.exchange_rates.evds import DailyRate

type RateFetcher = Callable[[date, date], Awaitable[Sequence[DailyRate]]]

#: The current lira exists since this day, and EVDS quotes these series in it.
FIRST_RATE_DAY = date(2005, 1, 1)
#: Start this much before the first transaction, so that a long holiday still has a rate before it.
MARGIN = timedelta(days=15)
ONE_DAY = timedelta(days=1)


@dataclass(frozen=True)
class Conversion:
    rate_date: date | None
    missing_currencies: list[str]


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
