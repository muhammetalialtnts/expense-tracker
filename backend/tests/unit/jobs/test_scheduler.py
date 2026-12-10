from datetime import UTC, datetime, timedelta

from sqlalchemy.ext.asyncio import create_async_engine

from app.core.db import create_session_factory
from app.jobs.recurring import run_recurring_job
from app.jobs.scheduler import RECURRING_JOB_ID, create_scheduler
from tests.support.clock import FrozenClock

NOW = datetime(2026, 1, 15, 12, tzinfo=UTC)


def test_scheduler_runs_the_recurring_job_on_the_interval_starting_now() -> None:
    # The engine connects lazily: nothing here touches a database.
    session_factory = create_session_factory(
        create_async_engine("postgresql+asyncpg://unused:unused@localhost/unused")
    )
    clock = FrozenClock(NOW)

    scheduler = create_scheduler(
        interval=timedelta(minutes=5), session_factory=session_factory, clock=clock
    )

    job = scheduler.get_job(RECURRING_JOB_ID)
    assert job.func is run_recurring_job
    assert job.args == (session_factory, clock)
    assert job.trigger.interval == timedelta(minutes=5)
    assert job.next_run_time == NOW
    assert job.max_instances == 1
    assert job.coalesce
    assert not scheduler.running
