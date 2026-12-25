"""The daily product prices job: read what every tracked product costs now and tell the owners of
those that got cheaper.

Shops are read side by side, but each one gets a single request at a time with a pause in between.
No transaction is open while a shop is asked.
"""

import asyncio
import logging
import uuid
from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass, field

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.clock import Clock
from app.core.live_updates import LiveUpdates
from app.modules.products import repository
from app.modules.products.service import (
    PRICE_MAX_AGE,
    read_or_none,
    store_reading_for_everyone,
)
from app.modules.products.shop_reader import ShopReader

logger = logging.getLogger(__name__)

PAUSE_SECONDS = 1.0
#: Vercel stops a run after 300 seconds, and the emails come after this job. What is left out is
#: read first the next day, because the products checked longest ago come first.
TIME_BUDGET_SECONDS = 120.0
#: After this many in a row the shop is taken to refuse, and is left alone until the next day.
MAX_FAILURES_IN_A_ROW = 3


@dataclass(frozen=True)
class PricesSummary:
    read: int = 0
    unreadable: int = 0
    notified_user_ids: frozenset[uuid.UUID] = field(default=frozenset())


@dataclass
class _Tally:
    read: int = 0
    unreadable: int = 0
    notified: set[uuid.UUID] = field(default_factory=set)
    # One reading is stored at a time, so the job needs a single database connection.
    storing: asyncio.Lock = field(default_factory=asyncio.Lock)


async def run_product_prices_job(
    session_factory: async_sessionmaker[AsyncSession],
    clock: Clock,
    reader: ShopReader,
    live_updates: LiveUpdates | None = None,
    *,
    pause_seconds: float = PAUSE_SECONDS,
    time_budget_seconds: float = TIME_BUDGET_SECONDS,
) -> PricesSummary:
    """One run. Prices read within the last hour are left alone, so a second run does nothing."""
    deadline = asyncio.get_running_loop().time() + time_budget_seconds
    async with session_factory() as session:
        links = await repository.list_links_to_read(session, clock.now() - PRICE_MAX_AGE)
    urls_by_shop: dict[str, list[str]] = defaultdict(list)
    for shop, url in links:
        urls_by_shop[shop].append(url)
    tally = _Tally()

    async def read_shop(shop: str, urls: Sequence[str]) -> None:
        failures_in_a_row = 0
        for position, url in enumerate(urls):
            if position:
                await asyncio.sleep(pause_seconds)
            if asyncio.get_running_loop().time() >= deadline:
                logger.warning("Out of time: %d products of %s wait", len(urls) - position, shop)
                return
            if await _read_product(session_factory, clock, reader, url, tally):
                failures_in_a_row = 0
                continue
            failures_in_a_row += 1
            if failures_in_a_row == MAX_FAILURES_IN_A_ROW:
                logger.warning("Product prices job left %s alone: it keeps failing", shop)
                return

    await asyncio.gather(*(read_shop(shop, urls) for shop, urls in urls_by_shop.items()))
    if live_updates is not None:
        await live_updates.publish(tally.notified)
    logger.info(
        "Product prices job read %d prices, %d failed, %d people notified",
        tally.read,
        tally.unreadable,
        len(tally.notified),
    )
    return PricesSummary(
        read=tally.read,
        unreadable=tally.unreadable,
        notified_user_ids=frozenset(tally.notified),
    )


async def _read_product(
    session_factory: async_sessionmaker[AsyncSession],
    clock: Clock,
    reader: ShopReader,
    url: str,
    tally: _Tally,
) -> bool:
    """Whether the shop gave a price."""
    try:
        data = await read_or_none(reader, url)
        async with tally.storing, session_factory() as session, session.begin():
            notified = await store_reading_for_everyone(session, url, data, clock)
    # Deliberately broad: one broken product must not keep everyone else's prices back.
    except Exception:
        logger.exception("Product prices job failed for one product")
        tally.unreadable += 1
        return False
    if data is None:
        tally.unreadable += 1
        return False
    tally.read += 1
    tally.notified |= notified
    return True
