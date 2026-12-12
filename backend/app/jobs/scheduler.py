"""APScheduler setup: runs the background jobs inside the API process.

The scheduler is started and stopped by the app's lifespan (`app/main.py`). Every API process may
start one: the recurring job takes an advisory lock, and storing exchange rates is idempotent.
Both jobs also run right after startup, to catch up on what was missed while the server was down.
"""

from datetime import UTC, timedelta

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.clock import Clock
from app.jobs.exchange_rates import RATE_TIMEZONE, run_exchange_rates_job
from app.jobs.recurring import run_recurring_job
from app.modules.exchange_rates.service import RateFetcher

RECURRING_JOB_ID = "post-due-recurring-payments"
EXCHANGE_RATES_JOB_ID = "fetch-exchange-rates"
#: The central bank publishes the day's rates around 15:30.
EXCHANGE_RATES_HOUR = 17


def create_scheduler() -> AsyncIOScheduler:
    return AsyncIOScheduler(timezone=UTC)


def add_recurring_job(
    scheduler: AsyncIOScheduler,
    *,
    interval: timedelta,
    session_factory: async_sessionmaker[AsyncSession],
    clock: Clock,
) -> None:
    scheduler.add_job(
        run_recurring_job,
        "interval",
        seconds=interval.total_seconds(),
        args=[session_factory, clock],
        id=RECURRING_JOB_ID,
        # A slow run is never overlapped by the next one, and missed ticks collapse into one.
        max_instances=1,
        coalesce=True,
        next_run_time=clock.now(),
    )


def add_exchange_rates_job(
    scheduler: AsyncIOScheduler,
    *,
    fetch: RateFetcher,
    session_factory: async_sessionmaker[AsyncSession],
    clock: Clock,
) -> None:
    """Every day at `EXCHANGE_RATES_HOUR` in Istanbul."""
    scheduler.add_job(
        run_exchange_rates_job,
        "cron",
        hour=EXCHANGE_RATES_HOUR,
        timezone=RATE_TIMEZONE,
        args=[session_factory, clock, fetch],
        id=EXCHANGE_RATES_JOB_ID,
        max_instances=1,
        coalesce=True,
        # However late, e.g. when the computer was asleep at that hour.
        misfire_grace_time=None,
        next_run_time=clock.now(),
    )
