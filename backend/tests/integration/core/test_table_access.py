from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession


async def test_every_table_is_closed_to_other_database_roles(db_session: AsyncSession) -> None:
    """A migration that adds a table must also enable row level security on it: online, the
    database's host would otherwise offer the table through its own API."""
    open_tables = await db_session.scalars(
        text(
            "SELECT tablename FROM pg_tables "
            "WHERE schemaname = current_schema() AND NOT rowsecurity"
        )
    )

    assert list(open_tables) == []
