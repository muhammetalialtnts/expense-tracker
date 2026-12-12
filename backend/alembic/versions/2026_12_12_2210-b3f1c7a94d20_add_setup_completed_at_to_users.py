"""add setup_completed_at to users

Revision ID: b3f1c7a94d20
Revises: 9160ef1acf25
Create Date: 2026-12-12 22:10:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "b3f1c7a94d20"
down_revision: str | Sequence[str] | None = "9160ef1acf25"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "users", sa.Column("setup_completed_at", sa.DateTime(timezone=True), nullable=True)
    )
    # People who already have an account have long since set the app up; only new sign-ups see it.
    op.execute("UPDATE users SET setup_completed_at = now()")


def downgrade() -> None:
    op.drop_column("users", "setup_completed_at")
