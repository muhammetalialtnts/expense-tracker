import asyncio

from alembic import command
from alembic.script import ScriptDirectory
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

from tests.conftest import make_alembic_config


def test_single_migration_head(migrated_database: str) -> None:
    script = ScriptDirectory.from_config(make_alembic_config(migrated_database))

    assert len(script.get_heads()) == 1, "Multiple Alembic heads: re-point down_revision"


def test_migrations_downgrade_and_upgrade_cleanly(migrated_database: str) -> None:
    config = make_alembic_config(migrated_database)

    command.downgrade(config, "base")
    command.upgrade(config, "head")


def test_existing_users_skip_the_first_time_setup(migrated_database: str) -> None:
    config = make_alembic_config(migrated_database)
    before_setup_column = "9160ef1acf25"

    async def run_sql(statement: str) -> list[tuple[object, ...]]:
        engine = create_async_engine(migrated_database, poolclass=NullPool)
        try:
            async with engine.begin() as connection:
                result = await connection.execute(text(statement))
                return [tuple(row) for row in result] if result.returns_rows else []
        finally:
            await engine.dispose()

    command.downgrade(config, before_setup_column)
    try:
        asyncio.run(
            run_sql(
                "INSERT INTO users (email, password_hash, name) "
                "VALUES ('old-user@example.com', 'x', 'Old')"
            )
        )
        command.upgrade(config, "head")
        rows = asyncio.run(
            run_sql(
                "SELECT setup_completed_at IS NOT NULL FROM users "
                "WHERE email = 'old-user@example.com'"
            )
        )
        assert rows == [(True,)]
    finally:
        command.upgrade(config, "head")
        asyncio.run(run_sql("DELETE FROM users WHERE email = 'old-user@example.com'"))
