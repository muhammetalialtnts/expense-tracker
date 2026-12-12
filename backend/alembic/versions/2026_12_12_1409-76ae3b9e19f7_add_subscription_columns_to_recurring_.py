"""add subscription columns to recurring payments

Revision ID: 76ae3b9e19f7
Revises: 30887681730b
Create Date: 2026-12-12 14:09:15.623980

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "76ae3b9e19f7"
down_revision: str | Sequence[str] | None = "30887681730b"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "recurring_payments",
        sa.Column("is_subscription", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )
    op.add_column(
        "recurring_payments", sa.Column("catalogue_service_id", sa.String(length=50), nullable=True)
    )
    op.add_column(
        "recurring_payments", sa.Column("catalogue_plan_id", sa.String(length=50), nullable=True)
    )
    op.create_check_constraint(
        op.f("ck_recurring_payments_catalogue_ids"),
        "recurring_payments",
        "(catalogue_service_id IS NULL) = (catalogue_plan_id IS NULL)"
        " AND (is_subscription OR catalogue_service_id IS NULL)",
    )


def downgrade() -> None:
    op.drop_constraint(
        op.f("ck_recurring_payments_catalogue_ids"), "recurring_payments", type_="check"
    )
    op.drop_column("recurring_payments", "catalogue_plan_id")
    op.drop_column("recurring_payments", "catalogue_service_id")
    op.drop_column("recurring_payments", "is_subscription")
