"""Application factory. `create_app()` is used by the server and by tests."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import timedelta

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.clock import SystemClock
from app.core.config import Settings, get_settings
from app.core.db import create_engine, create_session_factory
from app.core.errors import register_exception_handlers
from app.core.live_updates import LiveUpdates
from app.core.logging_config import configure_logging
from app.core.mailer import Mailer, SmtpMailer
from app.core.rate_limit import RateLimiter
from app.jobs.exchange_rates import evds_fetcher
from app.jobs.scheduler import (
    add_daily_email_job,
    add_exchange_rates_job,
    add_product_prices_job,
    add_receipt_sweep_job,
    add_recurring_job,
    create_scheduler,
)
from app.modules.accounts.router import router as accounts_router
from app.modules.ai.gemini import GeminiClient
from app.modules.ai.router import router as ai_router
from app.modules.assistant.router import router as assistant_router
from app.modules.auth.router import router as auth_router
from app.modules.budgets.router import router as budgets_router
from app.modules.categories.router import router as categories_router
from app.modules.daily_email.explanations import create_explainer
from app.modules.email_settings.router import router as email_settings_router
from app.modules.entry_suggestions.router import router as entry_suggestions_router
from app.modules.exchange_rates.router import router as exchange_rates_router
from app.modules.goals.router import router as goals_router
from app.modules.health.router import router as health_router
from app.modules.households.router import router as households_router
from app.modules.live_updates.router import router as live_updates_router
from app.modules.notifications.router import router as notifications_router
from app.modules.products.router import router as products_router
from app.modules.products.shop_reader import ShopReader
from app.modules.receipts.router import router as receipts_router
from app.modules.receipts.storage import LocalReceiptStore, ReceiptStore
from app.modules.receipts.supabase_storage import SupabaseReceiptStore
from app.modules.recurring.router import router as recurring_router
from app.modules.scheduled_jobs.router import router as scheduled_jobs_router
from app.modules.semantic_search.router import router as semantic_search_router
from app.modules.stats.router import router as stats_router
from app.modules.subscriptions.router import router as subscriptions_router
from app.modules.tags.router import router as tags_router
from app.modules.transactions.router import router as transactions_router
from app.modules.users.router import router as users_router

API_V1_PREFIX = "/api/v1"
PRODUCTS_ADDED_PER_HOUR = 40


@asynccontextmanager
async def _lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings: Settings = app.state.settings
    scheduler = _start_scheduler(app, settings) if settings.scheduler_enabled else None
    yield
    if scheduler is not None:
        scheduler.shutdown(wait=False)
    if isinstance(app.state.ai_client, GeminiClient):
        await app.state.ai_client.aclose()
    if isinstance(app.state.receipt_store, SupabaseReceiptStore):
        await app.state.receipt_store.aclose()
    if app.state.live_updates is not None:
        await app.state.live_updates.aclose()
    await app.state.shop_reader.aclose()
    await app.state.engine.dispose()


def _start_scheduler(app: FastAPI, settings: Settings) -> AsyncIOScheduler:
    scheduler = create_scheduler()
    if settings.recurring_job_enabled:
        add_recurring_job(
            scheduler,
            interval=settings.recurring_job_interval,
            session_factory=app.state.session_factory,
            clock=app.state.clock,
            live_updates=app.state.live_updates,
        )
    # An empty EVDS_API_KEY in .env means "no key" too.
    if settings.evds_api_key and (api_key := settings.evds_api_key.get_secret_value()):
        add_exchange_rates_job(
            scheduler,
            fetch=evds_fetcher(api_key),
            session_factory=app.state.session_factory,
            clock=app.state.clock,
        )
    add_receipt_sweep_job(
        scheduler,
        store=app.state.receipt_store,
        session_factory=app.state.session_factory,
        clock=app.state.clock,
    )
    add_product_prices_job(
        scheduler,
        reader=app.state.shop_reader,
        session_factory=app.state.session_factory,
        clock=app.state.clock,
        live_updates=app.state.live_updates,
    )
    if app.state.mailer is not None:
        add_daily_email_job(
            scheduler,
            mailer=app.state.mailer,
            origin=str(settings.frontend_origin).rstrip("/"),
            session_factory=app.state.session_factory,
            clock=app.state.clock,
            explainer=create_explainer(
                app.state.ai_client,
                app.state.session_factory,
                app.state.clock,
                daily_limit=settings.ai_daily_limit,
            ),
        )
    scheduler.start()
    return scheduler


def _create_receipt_store(settings: Settings) -> ReceiptStore:
    key = settings.supabase_secret_key
    if settings.supabase_url is None or key is None or not key.get_secret_value():
        return LocalReceiptStore(settings.receipts_dir)
    return SupabaseReceiptStore(
        project_url=str(settings.supabase_url),
        secret_key=key.get_secret_value(),
        bucket=settings.supabase_receipts_bucket,
    )


def _create_live_updates(settings: Settings) -> LiveUpdates | None:
    key = settings.supabase_secret_key
    if settings.supabase_url is None or key is None or not key.get_secret_value():
        return None
    if not settings.supabase_publishable_key:
        return None
    return LiveUpdates(
        project_url=str(settings.supabase_url),
        secret_key=key.get_secret_value(),
        publishable_key=settings.supabase_publishable_key,
    )


def _create_mailer(settings: Settings) -> Mailer | None:
    password = settings.smtp_password.get_secret_value() if settings.smtp_password else ""
    if not (settings.smtp_host and settings.smtp_username and password and settings.email_from):
        return None
    return SmtpMailer(
        host=settings.smtp_host,
        port=settings.smtp_port,
        username=settings.smtp_username,
        password=password,
        sender=settings.email_from,
    )


def _create_ai_client(settings: Settings) -> GeminiClient | None:
    # An empty GEMINI_API_KEY in .env means "no key" too.
    if settings.gemini_api_key is None or not settings.gemini_api_key.get_secret_value():
        return None
    return GeminiClient(
        api_key=settings.gemini_api_key.get_secret_value(),
        model=settings.gemini_model,
        embedding_model=settings.gemini_embedding_model,
    )


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    configure_logging(settings.log_level, json_output=settings.is_production)

    app = FastAPI(
        title="Hesapça API",
        version="0.1.0",
        docs_url=None if settings.is_production else "/docs",
        redoc_url=None,
        openapi_url=None if settings.is_production else "/openapi.json",
        lifespan=_lifespan,
    )
    # The engine connects lazily, so creating it here does not touch the database.
    engine = create_engine(
        str(settings.database_url), transaction_pooler=settings.database_transaction_pooler
    )
    app.state.settings = settings
    app.state.engine = engine
    app.state.session_factory = create_session_factory(engine)
    app.state.clock = SystemClock()
    app.state.receipt_store = _create_receipt_store(settings)
    app.state.live_updates = _create_live_updates(settings)
    app.state.shop_reader = ShopReader()
    app.state.mailer = _create_mailer(settings)
    app.state.ai_client = _create_ai_client(settings)
    app.state.auth_rate_limiter = RateLimiter(
        "auth",
        max_attempts=settings.auth_rate_limit_attempts,
        window=settings.auth_rate_limit_window,
    )

    # Invite lookups are limited per signed-in user, with the same numbers as logins.
    app.state.invite_rate_limiter = RateLimiter(
        "invite",
        max_attempts=settings.auth_rate_limit_attempts,
        window=settings.auth_rate_limit_window,
    )

    app.state.email_rate_limiter = RateLimiter(
        "email-confirmation",
        max_attempts=settings.email_confirmations_per_hour,
        window=timedelta(hours=1),
    )

    # Every new product means a request to a shop.
    app.state.product_rate_limiter = RateLimiter(
        "tracked-products", max_attempts=PRODUCTS_ADDED_PER_HOUR, window=timedelta(hours=1)
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    register_exception_handlers(app)

    app.include_router(health_router, prefix=API_V1_PREFIX)
    app.include_router(auth_router, prefix=API_V1_PREFIX)
    app.include_router(users_router, prefix=API_V1_PREFIX)
    app.include_router(accounts_router, prefix=API_V1_PREFIX)
    app.include_router(categories_router, prefix=API_V1_PREFIX)
    app.include_router(transactions_router, prefix=API_V1_PREFIX)
    app.include_router(tags_router, prefix=API_V1_PREFIX)
    app.include_router(receipts_router, prefix=API_V1_PREFIX)
    app.include_router(recurring_router, prefix=API_V1_PREFIX)
    app.include_router(subscriptions_router, prefix=API_V1_PREFIX)
    app.include_router(budgets_router, prefix=API_V1_PREFIX)
    app.include_router(notifications_router, prefix=API_V1_PREFIX)
    app.include_router(email_settings_router, prefix=API_V1_PREFIX)
    app.include_router(live_updates_router, prefix=API_V1_PREFIX)
    app.include_router(stats_router, prefix=API_V1_PREFIX)
    app.include_router(exchange_rates_router, prefix=API_V1_PREFIX)
    app.include_router(goals_router, prefix=API_V1_PREFIX)
    app.include_router(products_router, prefix=API_V1_PREFIX)
    app.include_router(households_router, prefix=API_V1_PREFIX)
    app.include_router(ai_router, prefix=API_V1_PREFIX)
    app.include_router(assistant_router, prefix=API_V1_PREFIX)
    app.include_router(entry_suggestions_router, prefix=API_V1_PREFIX)
    app.include_router(semantic_search_router, prefix=API_V1_PREFIX)
    app.include_router(scheduled_jobs_router, prefix=API_V1_PREFIX)
    return app


app = create_app()
