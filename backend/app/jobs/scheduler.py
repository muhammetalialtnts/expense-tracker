"""APScheduler setup: runs the background jobs inside the API process.

The scheduler is started and stopped by the app's lifespan (`app/main.py`). Every API process may
start one: the recurring job takes an advisory lock, and storing exchange rates is idempotent.
Both jobs also run right after startup, to catch up on what was missed while the server was down.
"""

from datetime import UTC, timedelta

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.clock import Clock
from app.core.live_updates import LiveUpdates
from app.core.mailer import Mailer
from app.jobs.daily_email import run_daily_email_job
from app.jobs.exchange_rates import RATE_TIMEZONE, run_exchange_rates_job
from app.jobs.product_prices import run_product_prices_job
from app.jobs.receipts import run_receipt_sweep_job
from app.jobs.recurring import run_recurring_job
from app.modules.daily_email.explanations import Explainer
from app.modules.exchange_rates.service import RateFetcher
from app.modules.products.shop_reader import ShopReader
from app.modules.receipts.storage import ReceiptStore

RECURRING_JOB_ID = "post-due-recurring-payments"
EXCHANGE_RATES_JOB_ID = "fetch-exchange-rates"
RECEIPT_SWEEP_JOB_ID = "sweep-receipt-files"
PRODUCT_PRICES_JOB_ID = "read-product-prices"
DAILY_EMAIL_JOB_ID = "send-daily-emails"
#: The central bank publishes the day's rates around 15:30.
EXCHANGE_RATES_HOUR = 17
#: A quiet hour (UTC) for the daily clean-up of receipt files.
RECEIPT_SWEEP_HOUR = 3
#: Early morning in Turkey; the same hour (UTC) as the online version's daily run.
DAILY_EMAIL_HOUR = 3
#: Before the daily email, which tells about cheaper products.
PRODUCT_PRICES_HOUR = 2


def create_scheduler() -> AsyncIOScheduler:
    return AsyncIOScheduler(timezone=UTC)


def add_recurring_job(
    scheduler: AsyncIOScheduler,
    *,
    interval: timedelta,
    session_factory: async_sessionmaker[AsyncSession],
    clock: Clock,
    live_updates: LiveUpdates | None = None,
) -> None:
    scheduler.add_job(
        run_recurring_job,
        "interval",
        seconds=interval.total_seconds(),
        args=[session_factory, clock, live_updates],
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


def add_receipt_sweep_job(
    scheduler: AsyncIOScheduler,
    *,
    store: ReceiptStore,
    session_factory: async_sessionmaker[AsyncSession],
    clock: Clock,
) -> None:
    """Every day at `RECEIPT_SWEEP_HOUR` UTC. Not run at startup: files younger than the safe age
    are never touched anyway, and startup is busy enough."""
    scheduler.add_job(
        run_receipt_sweep_job,
        "cron",
        hour=RECEIPT_SWEEP_HOUR,
        args=[store, session_factory, clock],
        id=RECEIPT_SWEEP_JOB_ID,
        max_instances=1,
        coalesce=True,
        misfire_grace_time=None,
    )


def add_product_prices_job(
    scheduler: AsyncIOScheduler,
    *,
    reader: ShopReader,
    session_factory: async_sessionmaker[AsyncSession],
    clock: Clock,
    live_updates: LiveUpdates | None = None,
) -> None:
    """Every day at `PRODUCT_PRICES_HOUR` UTC."""
    scheduler.add_job(
        run_product_prices_job,
        "cron",
        hour=PRODUCT_PRICES_HOUR,
        args=[session_factory, clock, reader, live_updates],
        id=PRODUCT_PRICES_JOB_ID,
        max_instances=1,
        coalesce=True,
        misfire_grace_time=None,
    )


def add_daily_email_job(
    scheduler: AsyncIOScheduler,
    *,
    mailer: Mailer,
    origin: str,
    session_factory: async_sessionmaker[AsyncSession],
    clock: Clock,
    explainer: Explainer | None = None,
) -> None:
    """Every day at `DAILY_EMAIL_HOUR` UTC."""
    scheduler.add_job(
        run_daily_email_job,
        "cron",
        hour=DAILY_EMAIL_HOUR,
        args=[session_factory, mailer, clock, origin, explainer],
        id=DAILY_EMAIL_JOB_ID,
        max_instances=1,
        coalesce=True,
        misfire_grace_time=None,
    )
