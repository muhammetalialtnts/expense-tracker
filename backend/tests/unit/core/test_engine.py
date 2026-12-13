from sqlalchemy import NullPool

from app.core.db import async_driver_url, create_engine

PLAIN_URL = "postgresql://someone:p%40ss@db.example.com:6543/postgres"


def test_a_plain_address_gets_the_async_driver_and_keeps_its_password() -> None:
    assert async_driver_url(PLAIN_URL) == PLAIN_URL.replace("postgresql:", "postgresql+asyncpg:")


def test_connections_are_pooled_here_by_default() -> None:
    assert not isinstance(create_engine(PLAIN_URL).pool, NullPool)


def test_a_transaction_pooler_keeps_the_connections_instead() -> None:
    assert isinstance(create_engine(PLAIN_URL, transaction_pooler=True).pool, NullPool)
