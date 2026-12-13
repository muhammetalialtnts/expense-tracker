"""Create rate_limit_windows

Revision ID: c5e81a7f3d42
Revises: 7b2f4c9d1e30
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "c5e81a7f3d42"
down_revision: str | None = "7b2f4c9d1e30"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "rate_limit_windows",
        sa.Column("key_hash", sa.String(length=64), nullable=False),
        sa.Column("attempts", sa.Integer(), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("key_hash", name=op.f("pk_rate_limit_windows")),
    )
    op.execute("ALTER TABLE rate_limit_windows ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("rate_limit_windows")
