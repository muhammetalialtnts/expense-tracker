"""create notifications

Revision ID: 1f34ebe5c3c7
Revises: 76ae3b9e19f7
Create Date: 2026-12-12 16:33:39.496837

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "1f34ebe5c3c7"
down_revision: str | Sequence[str] | None = "76ae3b9e19f7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "notifications",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("event_key", sa.String(length=150), nullable=False),
        sa.Column(
            "kind",
            sa.Enum(
                "budget_almost_used",
                "budget_limit_reached",
                "budget_exceeded",
                "payment_due",
                "payment_posted",
                "subscription_summary",
                name="kind",
                native_enum=False,
                create_constraint=True,
                length=30,
            ),
            nullable=False,
        ),
        sa.Column("budget_id", sa.Uuid(), nullable=True),
        sa.Column("recurring_payment_id", sa.Uuid(), nullable=True),
        sa.Column("subject", sa.String(length=100), nullable=True),
        sa.Column("amount_minor", sa.BigInteger(), nullable=False),
        sa.Column("limit_minor", sa.BigInteger(), nullable=True),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column("event_date", sa.Date(), nullable=False),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint("currency ~ '^[A-Z]{3}$'", name=op.f("ck_notifications_currency_iso")),
        sa.CheckConstraint("amount_minor > 0", name=op.f("ck_notifications_amount_positive")),
        sa.CheckConstraint("limit_minor > 0", name=op.f("ck_notifications_limit_positive")),
        sa.ForeignKeyConstraint(
            ["budget_id"],
            ["budgets.id"],
            name=op.f("fk_notifications_budget_id_budgets"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["recurring_payment_id"],
            ["recurring_payments.id"],
            name=op.f("fk_notifications_recurring_payment_id_recurring_payments"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_notifications_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_notifications")),
        sa.UniqueConstraint(
            "user_id", "event_key", name=op.f("uq_notifications_user_id_event_key")
        ),
    )
    op.create_index(
        op.f("ix_notifications_budget_id"), "notifications", ["budget_id"], unique=False
    )
    op.create_index(
        op.f("ix_notifications_recurring_payment_id"),
        "notifications",
        ["recurring_payment_id"],
        unique=False,
    )
    op.create_index(
        "ix_notifications_user_id_created_at",
        "notifications",
        ["user_id", "created_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_notifications_user_id_created_at", table_name="notifications")
    op.drop_index(op.f("ix_notifications_recurring_payment_id"), table_name="notifications")
    op.drop_index(op.f("ix_notifications_budget_id"), table_name="notifications")
    op.drop_table("notifications")
