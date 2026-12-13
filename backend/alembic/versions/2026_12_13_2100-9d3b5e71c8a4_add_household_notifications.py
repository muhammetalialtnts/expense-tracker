"""Add household notifications

Revision ID: 9d3b5e71c8a4
Revises: e4a90c6b2f17
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "9d3b5e71c8a4"
down_revision: str | None = "e4a90c6b2f17"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_OLD_KINDS = (
    "budget_almost_used",
    "budget_limit_reached",
    "budget_exceeded",
    "payment_due",
    "payment_posted",
    "subscription_summary",
    "subscription_renewal",
    "price_changed",
)
_NEW_KINDS = (
    "household_payment_received",
    "household_payment_sent",
    "household_expense_shared",
    "household_member_joined",
)
_LINKS = (
    ("household_id", "households"),
    ("household_settlement_id", "household_settlements"),
    ("shared_expense_id", "shared_expenses"),
)


def _in_kinds(kinds: Sequence[str]) -> str:
    return "kind IN (" + ", ".join(f"'{kind}'" for kind in kinds) + ")"


def _replace_kinds(kinds: Sequence[str]) -> None:
    op.drop_constraint(op.f("ck_notifications_kind"), "notifications", type_="check")
    op.create_check_constraint(op.f("ck_notifications_kind"), "notifications", _in_kinds(kinds))


def upgrade() -> None:
    _replace_kinds(_OLD_KINDS + _NEW_KINDS)
    op.add_column("notifications", sa.Column("actor_name", sa.String(length=100), nullable=True))
    for column, table in _LINKS:
        op.add_column("notifications", sa.Column(column, sa.Uuid(), nullable=True))
        op.create_index(op.f(f"ix_notifications_{column}"), "notifications", [column])
        op.create_foreign_key(
            op.f(f"fk_notifications_{column}_{table}"),
            "notifications",
            table,
            [column],
            ["id"],
            ondelete="CASCADE",
        )
    op.alter_column("notifications", "amount_minor", existing_type=sa.BigInteger(), nullable=True)
    op.alter_column("notifications", "currency", existing_type=sa.String(length=3), nullable=True)
    op.create_check_constraint(
        op.f("ck_notifications_has_amount"),
        "notifications",
        "kind = 'household_member_joined' OR (amount_minor IS NOT NULL AND currency IS NOT NULL)",
    )


def downgrade() -> None:
    # The old version doesn't know these kinds. They are found again after the next upgrade.
    op.execute(f"DELETE FROM notifications WHERE {_in_kinds(_NEW_KINDS)}")
    op.drop_constraint(op.f("ck_notifications_has_amount"), "notifications", type_="check")
    op.alter_column("notifications", "currency", existing_type=sa.String(length=3), nullable=False)
    op.alter_column("notifications", "amount_minor", existing_type=sa.BigInteger(), nullable=False)
    for column, _ in _LINKS:
        op.drop_column("notifications", column)
    op.drop_column("notifications", "actor_name")
    _replace_kinds(_OLD_KINDS)
