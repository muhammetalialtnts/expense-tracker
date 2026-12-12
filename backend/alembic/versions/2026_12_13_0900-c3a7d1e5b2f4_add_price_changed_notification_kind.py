"""add price changed notification kind

Revision ID: c3a7d1e5b2f4
Revises: b7c4e1a95d02
Create Date: 2026-12-13 09:00:00.000000

"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "c3a7d1e5b2f4"
down_revision: str | Sequence[str] | None = "b7c4e1a95d02"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

KIND_CONSTRAINT = "ck_notifications_kind"
OLD_KINDS = (
    "budget_almost_used",
    "budget_limit_reached",
    "budget_exceeded",
    "payment_due",
    "payment_posted",
    "subscription_summary",
    "subscription_renewal",
)


def _kind_condition(kinds: Sequence[str]) -> str:
    return "kind IN (" + ", ".join(f"'{kind}'" for kind in kinds) + ")"


def upgrade() -> None:
    op.drop_constraint(op.f(KIND_CONSTRAINT), "notifications", type_="check")
    op.create_check_constraint(
        op.f(KIND_CONSTRAINT), "notifications", _kind_condition([*OLD_KINDS, "price_changed"])
    )


def downgrade() -> None:
    # The old constraint would refuse these rows; they are only a hint to update a price.
    op.execute("DELETE FROM notifications WHERE kind = 'price_changed'")
    op.drop_constraint(op.f(KIND_CONSTRAINT), "notifications", type_="check")
    op.create_check_constraint(op.f(KIND_CONSTRAINT), "notifications", _kind_condition(OLD_KINDS))
