"""Remember what the daily email has sent

Revision ID: d4f1c8b7a603
Revises: b7e3a95d2c64
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "d4f1c8b7a603"
down_revision: str | None = "b7e3a95d2c64"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "notifications", sa.Column("emailed_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column("email_settings", sa.Column("last_emailed_on", sa.Date(), nullable=True))


def downgrade() -> None:
    op.drop_column("email_settings", "last_emailed_on")
    op.drop_column("notifications", "emailed_at")
