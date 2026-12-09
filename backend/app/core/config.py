"""Application settings, loaded from environment variables (and `backend/.env` in development).

Invalid values raise a `pydantic.ValidationError` when settings are first loaded, so the app
fails fast at startup instead of misbehaving later.
"""

from enum import StrEnum
from functools import lru_cache
from typing import Literal

from pydantic import AnyHttpUrl
from pydantic_settings import BaseSettings, SettingsConfigDict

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

    @property
    def is_production(self) -> bool:
        return self.environment is Environment.PRODUCTION

    @property
    def cors_origins(self) -> list[str]:
        # Browsers send the Origin header without a trailing slash; pydantic adds one to URLs.
        return [str(self.frontend_origin).rstrip("/")]


@lru_cache
def get_settings() -> Settings:
    return Settings()
