"""Shared fixtures.

Database tests run against the real Postgres database in TEST_DATABASE_URL. It is migrated to the
latest revision once per test run; every test then runs inside one outer transaction that is
rolled back afterwards, so tests never see each other's data. The app's per-request transactions
become savepoints inside that outer transaction.
"""

from collections.abc import AsyncIterator
from datetime import UTC, datetime
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy import NullPool
from sqlalchemy.ext.asyncio import (
    AsyncConnection,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.config import Environment, Settings, get_settings
from app.main import create_app
from tests.support.clock import FrozenClock

BACKEND_DIR = Path(__file__).resolve().parents[1]
FROZEN_NOW = datetime(2026, 1, 15, 12, 0, tzinfo=UTC)


def make_alembic_config(database_url: str) -> Config:
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    # configparser treats % as interpolation, which would break URL-encoded passwords.
    config.set_main_option("sqlalchemy.url", database_url.replace("%", "%%"))
    config.attributes["configure_logger"] = False
    return config


@pytest.fixture(scope="session")
def test_database_url() -> str:
    url = get_settings().test_database_url
    if url is None:
        pytest.fail("TEST_DATABASE_URL is not set (see backend/.env.example)")
    return str(url)


@pytest.fixture(scope="session")
def migrated_database(test_database_url: str) -> str:
    command.upgrade(make_alembic_config(test_database_url), "head")
    return test_database_url


@pytest.fixture
async def db_connection(migrated_database: str) -> AsyncIterator[AsyncConnection]:
    engine = create_async_engine(migrated_database, poolclass=NullPool)
    async with engine.connect() as connection:
        transaction = await connection.begin()
        try:
            yield connection
        finally:
            await transaction.rollback()
    await engine.dispose()


@pytest.fixture
def db_session_factory(db_connection: AsyncConnection) -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(
        bind=db_connection,
        expire_on_commit=False,
        join_transaction_mode="create_savepoint",
    )


@pytest.fixture
async def db_session(
    db_session_factory: async_sessionmaker[AsyncSession],
) -> AsyncIterator[AsyncSession]:
    async with db_session_factory() as session:
        yield session


@pytest.fixture
def clock() -> FrozenClock:
    return FrozenClock(FROZEN_NOW)


@pytest.fixture
def settings(test_database_url: str, tmp_path: Path) -> Settings:
    return Settings(
        receipts_dir=tmp_path / "receipts",
        environment=Environment.TEST,
        database_url=test_database_url,  # type: ignore[arg-type]
        recurring_job_enabled=False,
        evds_api_key=None,
        gemini_api_key=None,
    )


@pytest.fixture
def app(
    settings: Settings,
    db_session_factory: async_sessionmaker[AsyncSession],
    clock: FrozenClock,
) -> FastAPI:
    app = create_app(settings)
    app.state.session_factory = db_session_factory
    app.state.clock = clock
    return app


async def make_client(app: FastAPI) -> AsyncClient:
    # raise_app_exceptions=False lets tests assert on the 500 response instead of the raw error.
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    return AsyncClient(transport=transport, base_url="http://test")


@pytest.fixture
async def client(app: FastAPI) -> AsyncIterator[AsyncClient]:
    async with await make_client(app) as http_client:
        yield http_client
