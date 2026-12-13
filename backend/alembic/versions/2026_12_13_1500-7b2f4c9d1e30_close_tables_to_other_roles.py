"""Close the tables to every database role except their owner

Supabase offers the tables of the public schema through an API of its own. With row level
security on and no policies, that API returns nothing. The app connects as the owner, whom this
doesn't affect.

Revision ID: 7b2f4c9d1e30
Revises: 48c8e44646f4
"""

from collections.abc import Sequence

from alembic import op

revision: str = "7b2f4c9d1e30"
down_revision: str | None = "48c8e44646f4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_FOR_EACH_OWN_TABLE = """
DO $$
DECLARE table_name text;
BEGIN
    FOR table_name IN
        SELECT tablename FROM pg_tables
        WHERE schemaname = current_schema() AND tableowner = current_user
    LOOP
        EXECUTE format('ALTER TABLE %I {action} ROW LEVEL SECURITY', table_name);
    END LOOP;
END $$
"""


def upgrade() -> None:
    op.execute(_FOR_EACH_OWN_TABLE.replace("{action}", "ENABLE"))


def downgrade() -> None:
    op.execute(_FOR_EACH_OWN_TABLE.replace("{action}", "DISABLE"))
