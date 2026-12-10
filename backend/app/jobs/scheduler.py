"""APScheduler setup: runs the recurring payments job inside the API process.

Every API process may start a scheduler; the job's advisory lock makes sure only one of them posts
at a time. The scheduler is started and stopped by the app's lifespan (`app/main.py`).
"""

from datetime import UTC, timedelta

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.clock import Clock
from app.jobs.recurring import run_recurring_job

RECURRING_JOB_ID = "post-due-recurring-payments"


def create_scheduler(
    *,
    interval: timedelta,
    session_factory: async_sessionmaker[AsyncSession],
    clock: Clock,
) -> AsyncIOScheduler:
    """A scheduler that runs the recurring job every `interval`, first right after startup so
    occurrences missed while the server was down are caught up straight away."""
    scheduler = AsyncIOScheduler(timezone=UTC)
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
    return scheduler
