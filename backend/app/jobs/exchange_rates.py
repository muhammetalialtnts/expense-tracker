"""The daily exchange rates job: fetch the rates that are not stored yet."""

import logging
from collections.abc import Sequence
from datetime import date
from zoneinfo import ZoneInfo

import httpx
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.clock import Clock
from app.domain.dates import today_in
from app.modules.exchange_rates import evds
from app.modules.exchange_rates.evds import DailyRate, RateSourceError
from app.modules.exchange_rates.service import RateFetcher, update_rates

logger = logging.getLogger(__name__)

#: The rates belong to the bank's day, whatever the users' timezones are.
RATE_TIMEZONE = ZoneInfo("Europe/Istanbul")


def evds_fetcher(api_key: str) -> RateFetcher:
    async def fetch(start: date, end: date) -> Sequence[DailyRate]:
        async with httpx.AsyncClient() as client:
            return await evds.fetch_rates(client, api_key, start, end)

    return fetch


async def run_exchange_rates_job(
    session_factory: async_sessionmaker[AsyncSession], clock: Clock, fetch: RateFetcher
) -> int | None:
    """One run. If the source fails it returns `None` and the stored rates stay in use; the next
    run fetches the days that are still missing."""
    try:
        count = await update_rates(session_factory, fetch, today_in(RATE_TIMEZONE, clock.now()))
    except RateSourceError as exc:
        logger.warning("Exchange rates were not updated: %s", exc)
        return None
    logger.info("Exchange rates job fetched %d rates", count)
    return count
