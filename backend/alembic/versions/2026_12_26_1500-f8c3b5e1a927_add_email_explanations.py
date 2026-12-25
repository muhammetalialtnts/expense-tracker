"""Let users have AI explanations in the daily email

Revision ID: f8c3b5e1a927
Revises: e6a2d9f4b815
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "f8c3b5e1a927"
down_revision: str | None = "e6a2d9f4b815"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "email_settings",
        sa.Column("has_ai_explanations", sa.Boolean(), server_default=sa.false(), nullable=False),
    )


def downgrade() -> None:
    op.drop_column("email_settings", "has_ai_explanations")
