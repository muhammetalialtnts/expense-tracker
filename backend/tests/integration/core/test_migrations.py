from alembic import command
from alembic.script import ScriptDirectory

from tests.conftest import make_alembic_config


def test_single_migration_head(migrated_database: str) -> None:
    script = ScriptDirectory.from_config(make_alembic_config(migrated_database))

    assert len(script.get_heads()) == 1, "Multiple Alembic heads: re-point down_revision"


def test_migrations_downgrade_and_upgrade_cleanly(migrated_database: str) -> None:
    config = make_alembic_config(migrated_database)

    command.downgrade(config, "base")
    command.upgrade(config, "head")
