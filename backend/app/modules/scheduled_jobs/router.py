from functools import partial

from fastapi import APIRouter, Depends, Request

from app.core.clock import ClockDep
from app.core.config import SettingsDep
from app.jobs.daily_email import run_daily_email_job
from app.jobs.exchange_rates import evds_fetcher, run_exchange_rates_job
from app.jobs.product_prices import run_product_prices_job
from app.jobs.receipts import run_receipt_sweep_job
from app.jobs.recurring import run_recurring_job
from app.modules.daily_email.explanations import create_explainer
from app.modules.receipts.dependencies import ReceiptStoreDep
from app.modules.scheduled_jobs.dependencies import require_cron_secret
from app.modules.scheduled_jobs.schemas import ScheduledJobsRead
from app.modules.scheduled_jobs.service import Job, run_jobs

router = APIRouter(prefix="/scheduled-jobs", tags=["scheduled jobs"])


# A GET because that is what Vercel's scheduler sends. Left out of the API description: it is not
# for the frontend. Running it twice is harmless, every job only does what is still to be done.
@router.get(
    "/run",
    response_model=ScheduledJobsRead,
    dependencies=[Depends(require_cron_secret)],
    include_in_schema=False,
)
async def run_scheduled_jobs(
    request: Request, settings: SettingsDep, clock: ClockDep, store: ReceiptStoreDep
) -> ScheduledJobsRead:
    session_factory = request.app.state.session_factory
    jobs: dict[str, Job] = {}
    if settings.recurring_job_enabled:
        jobs["recurring-payments"] = partial(
            run_recurring_job, session_factory, clock, request.app.state.live_updates
        )
    if settings.evds_api_key and (api_key := settings.evds_api_key.get_secret_value()):
        fetch = evds_fetcher(api_key)
        jobs["exchange-rates"] = partial(run_exchange_rates_job, session_factory, clock, fetch)
    jobs["receipt-sweep"] = partial(run_receipt_sweep_job, store, session_factory, clock)
    state = request.app.state
    jobs["product-prices"] = partial(
        run_product_prices_job, session_factory, clock, state.shop_reader, state.live_updates
    )
    # Last: the recurring payments and the prices notify too.
    if (mailer := state.mailer) is not None:
        origin = str(settings.frontend_origin).rstrip("/")
        explainer = create_explainer(
            state.ai_client, session_factory, clock, daily_limit=settings.ai_daily_limit
        )
        jobs["daily-email"] = partial(
            run_daily_email_job, session_factory, mailer, clock, origin, explainer
        )
    return ScheduledJobsRead(ran=await run_jobs(jobs))
