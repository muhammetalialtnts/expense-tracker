"""The daily exchange rates job with a fake rate source. Today is 2026-01-15."""

from collections.abc import Sequence
from datetime import date
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.jobs.exchange_rates import run_exchange_rates_job
from app.models import ExchangeRate
from app.modules.exchange_rates.evds import DailyRate, RateSourceError
from app.modules.exchange_rates.repository import add_rates
from tests.integration.conftest import Book, post_json
from tests.support.clock import FrozenClock
from tests.support.rates import rate

type SessionFactory = async_sessionmaker[AsyncSession]


class FakeSource:
    def __init__(self, *rates: DailyRate) -> None:
        self.rates = rates
        self.asked: list[tuple[date, date]] = []

    async def __call__(self, start: date, end: date) -> Sequence[DailyRate]:
        self.asked.append((start, end))
        return [rate for rate in self.rates if start <= rate.rate_date <= end]


async def stored(session: AsyncSession) -> list[tuple[str, date, Decimal]]:
    rows = await session.scalars(select(ExchangeRate).order_by(ExchangeRate.rate_date))
    return [(row.currency, row.rate_date, row.lira_per_unit) for row in rows]


async def test_fetches_back_to_the_first_transaction_then_only_new_days(
    ada: AsyncClient,
    book: Book,
    db_session_factory: SessionFactory,
    db_session: AsyncSession,
    clock: FrozenClock,
) -> None:
    expense = {
        "type": "expense",
        "account_id": book.euro,
        "category_id": book.food,
        "amount_minor": 100,
        "occurred_on": "2025-12-20",
    }
    await post_json(ada, "/api/v1/transactions", expense)
    source = FakeSource(rate("USD", "2025-12-05", "40.5"), rate("USD", "2026-01-14", "41.25"))

    first = await run_exchange_rates_job(db_session_factory, clock, source)
    second = await run_exchange_rates_job(db_session_factory, clock, source)

    assert (first, second) == (2, 0)
    assert source.asked == [
        (date(2025, 12, 5), date(2026, 1, 15)),
        (date(2026, 1, 15), date(2026, 1, 15)),
    ]
    assert await stored(db_session) == [
        ("USD", date(2025, 12, 5), Decimal("40.5")),
        ("USD", date(2026, 1, 14), Decimal("41.25")),
    ]


async def test_a_stored_rate_is_never_changed(db_session: AsyncSession) -> None:
    await add_rates(db_session, [rate("USD", "2026-01-14", "41")])
    await add_rates(db_session, [rate("USD", "2026-01-14", "99")])

    assert await stored(db_session) == [("USD", date(2026, 1, 14), Decimal(41))]


async def test_stored_rates_survive_when_the_source_is_down(
    db_session_factory: SessionFactory,
    db_session: AsyncSession,
    clock: FrozenClock,
    caplog: pytest.LogCaptureFixture,
) -> None:
    async def down(_start: date, _end: date) -> Sequence[DailyRate]:
        raise RateSourceError("EVDS request failed")

    async with db_session_factory() as session, session.begin():
        await add_rates(session, [rate("USD", "2026-01-14", "41")])

    assert await run_exchange_rates_job(db_session_factory, clock, down) is None

    assert "were not updated" in caplog.text
    assert len(await stored(db_session)) == 1
