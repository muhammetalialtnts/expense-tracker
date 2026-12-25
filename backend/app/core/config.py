"""Application settings, loaded from environment variables (and `backend/.env` in development).

Invalid or missing values raise a `pydantic.ValidationError` when settings are first loaded, so
the app fails fast at startup instead of misbehaving later.
"""

from datetime import timedelta
from enum import StrEnum
from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal

from fastapi import Depends, Request
from pydantic import AnyHttpUrl, Field, PostgresDsn, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]

LogLevel = Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"]


class Environment(StrEnum):
    DEVELOPMENT = "development"
    TEST = "test"
    PRODUCTION = "production"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    environment: Environment = Environment.DEVELOPMENT
    log_level: LogLevel = "INFO"
    frontend_origin: AnyHttpUrl = AnyHttpUrl("http://localhost:5173")

    database_url: PostgresDsn
    # On when DATABASE_URL goes through a pooler in transaction mode (Supabase, port 6543).
    database_transaction_pooler: bool = False
    # Only needed to run the test suite.
    test_database_url: PostgresDsn | None = None

    session_cookie_name: str = "expense_session"
    # Sessions slide: each use within the second half of this period renews them.
    session_ttl_days: int = Field(default=30, ge=1)
    # Login/register attempts allowed per client IP within the window.
    auth_rate_limit_attempts: int = Field(default=10, ge=1)
    auth_rate_limit_window_seconds: int = Field(default=60, ge=1)
    # The header with the visitor's IP address, for hosts that put a proxy in front of the API
    # (Vercel: X-Real-IP). Only set it where the proxy overwrites what visitors send themselves.
    client_ip_header: str | None = None
    # The timer inside the API process. Off on hosts that stop the process between requests.
    scheduler_enabled: bool = True
    # Lets the host's scheduler run the timed jobs over HTTP instead. Without one nobody can.
    cron_secret: SecretStr | None = Field(default=None, min_length=16)
    # The recurring payments job (APScheduler in the API process). Off unless enabled, so tests,
    # CI and one-off commands never post transactions in the background.
    recurring_job_enabled: bool = False
    recurring_job_interval_seconds: int = Field(default=300, ge=10)

    # Key for the central bank's exchange rates (EVDS). Without one no rates are fetched.
    evds_api_key: SecretStr | None = None

    # The mail service, for notifications by email. Without all of these the feature is off.
    smtp_host: str | None = None
    # 587 (the connection is switched to an encrypted one) or 465 (encrypted from the start).
    smtp_port: int = Field(default=587, ge=1, le=65535)
    smtp_username: str | None = None
    smtp_password: SecretStr | None = None
    # The address the emails come from; the mail service must have verified it.
    email_from: str | None = None
    # Confirmation emails one user may ask for per hour.
    email_confirmations_per_hour: int = Field(default=5, ge=1)

    # Key for Google Gemini. Without one the AI features are off for everyone.
    gemini_api_key: SecretStr | None = None
    gemini_model: str = "gemini-3.5-flash-lite"
    # Stored vectors belong to the model that made them: changing it means embedding again.
    gemini_embedding_model: str = "gemini-embedding-2"
    # Questions, receipts and so on that one user may use AI for per day.
    ai_daily_limit: int = Field(default=50, ge=1)

    # Private folder for receipt files. It is never served as static files; only the API reads it,
    # for the owner. Relative paths are relative to where the API is started (`backend/`).
    receipts_dir: Path = BACKEND_DIR / "var" / "receipts"
    # With both of these set, the files go to a private Supabase Storage bucket instead.
    supabase_url: AnyHttpUrl | None = None
    supabase_secret_key: SecretStr | None = None
    supabase_receipts_bucket: str = "receipts"
    # With this one too, open apps hear about changes right away (Supabase Realtime). It is made for
    # browsers, so it is no secret.
    supabase_publishable_key: str | None = None
    # Lower it where the host limits uploads (Vercel: 4.5 MB). Same as VITE_RECEIPT_MAX_MB.
    receipt_max_mb: int = Field(default=10, ge=1, le=10)

    @property
    def is_production(self) -> bool:
        return self.environment is Environment.PRODUCTION

    @property
    def session_ttl(self) -> timedelta:
        return timedelta(days=self.session_ttl_days)

    @property
    def auth_rate_limit_window(self) -> timedelta:
        return timedelta(seconds=self.auth_rate_limit_window_seconds)

    @property
    def receipt_max_bytes(self) -> int:
        return self.receipt_max_mb * 1024 * 1024

    @property
    def recurring_job_interval(self) -> timedelta:
        return timedelta(seconds=self.recurring_job_interval_seconds)

    @property
    def cors_origins(self) -> list[str]:
        # Browsers send the Origin header without a trailing slash; pydantic adds one to URLs.
        return [str(self.frontend_origin).rstrip("/")]


@lru_cache
def get_settings() -> Settings:
    return Settings()


def get_app_settings(request: Request) -> Settings:
    """The settings the running app was created with (tests pass their own)."""
    settings: Settings = request.app.state.settings
    return settings


SettingsDep = Annotated[Settings, Depends(get_app_settings)]
