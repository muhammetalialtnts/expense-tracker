from collections.abc import Sequence
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.db import create_session_factory
from app.jobs.exchange_rates import run_exchange_rates_job
from app.jobs.receipts import run_receipt_sweep_job
from app.jobs.recurring import run_recurring_job
from app.jobs.scheduler import (
    EXCHANGE_RATES_JOB_ID,
    RECEIPT_SWEEP_JOB_ID,
    RECURRING_JOB_ID,
    add_exchange_rates_job,
    add_receipt_sweep_job,
    add_recurring_job,
    create_scheduler,
)
from app.modules.exchange_rates.evds import DailyRate
from app.modules.receipts.storage import LocalReceiptStore
from tests.support.clock import FrozenClock

NOW = datetime(2026, 1, 15, 12, tzinfo=UTC)


@pytest.fixture
def session_factory() -> async_sessionmaker[AsyncSession]:
    # The engine connects lazily: nothing here touches a database.
    return create_session_factory(
        create_async_engine("postgresql+asyncpg://unused:unused@localhost/unused")
    )


def test_the_recurring_job_runs_on_the_interval_starting_now(
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    clock = FrozenClock(NOW)
    scheduler = create_scheduler()

    add_recurring_job(
        scheduler, interval=timedelta(minutes=5), session_factory=session_factory, clock=clock
    )

    job = scheduler.get_job(RECURRING_JOB_ID)
    assert job.func is run_recurring_job
    assert job.args == (session_factory, clock, None)
    assert job.trigger.interval == timedelta(minutes=5)
    assert job.next_run_time == NOW
    assert job.max_instances == 1
    assert job.coalesce
    assert not scheduler.running


def test_the_exchange_rates_job_runs_now_and_then_every_day_at_17_in_istanbul(
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    async def fetch(_start: date, _end: date) -> Sequence[DailyRate]:
        return []

    clock = FrozenClock(NOW)
    scheduler = create_scheduler()

    add_exchange_rates_job(scheduler, fetch=fetch, session_factory=session_factory, clock=clock)

    job = scheduler.get_job(EXCHANGE_RATES_JOB_ID)
    assert job.func is run_exchange_rates_job
    assert job.args == (session_factory, clock, fetch)
    assert job.next_run_time == NOW
    first = job.trigger.get_next_fire_time(None, NOW)
    second = job.trigger.get_next_fire_time(first, first + timedelta(seconds=1))
    assert first == datetime(2026, 1, 15, 14, tzinfo=UTC)
    assert second - first == timedelta(days=1)


def test_the_receipt_sweep_runs_every_day_at_3_utc(
    session_factory: async_sessionmaker[AsyncSession], tmp_path: Path
) -> None:
    clock = FrozenClock(NOW)
    store = LocalReceiptStore(tmp_path)
    scheduler = create_scheduler()

    add_receipt_sweep_job(scheduler, store=store, session_factory=session_factory, clock=clock)

    job = scheduler.get_job(RECEIPT_SWEEP_JOB_ID)
    assert job.func is run_receipt_sweep_job
    assert job.args == (store, session_factory, clock)
    first = job.trigger.get_next_fire_time(None, NOW)
    second = job.trigger.get_next_fire_time(first, first + timedelta(seconds=1))
    assert first == datetime(2026, 1, 16, 3, tzinfo=UTC)
    assert second - first == timedelta(days=1)
