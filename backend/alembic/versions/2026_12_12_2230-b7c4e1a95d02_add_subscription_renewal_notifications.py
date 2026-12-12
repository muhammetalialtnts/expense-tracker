"""add subscription renewal notifications

Revision ID: b7c4e1a95d02
Revises: 9160ef1acf25
Create Date: 2026-12-12 22:30:00.000000

"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "b7c4e1a95d02"
down_revision: str | Sequence[str] | None = "9160ef1acf25"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# The model names the constraint `kind`; the naming convention makes it `ck_notifications_kind`.
CONSTRAINT = "kind"
OLD_KINDS = (
    "budget_almost_used",
    "budget_limit_reached",
    "budget_exceeded",
    "payment_due",
    "payment_posted",
    "subscription_summary",
)
NEW_KIND = "subscription_renewal"


def _kind_check(kinds: Sequence[str]) -> str:
    return "kind IN (" + ", ".join(f"'{kind}'" for kind in kinds) + ")"


def upgrade() -> None:
    op.drop_constraint(CONSTRAINT, "notifications", type_="check")
    op.create_check_constraint(CONSTRAINT, "notifications", _kind_check([*OLD_KINDS, NEW_KIND]))


def downgrade() -> None:
    # Renewal reminders are found again from the subscriptions, so deleting them loses nothing
    # but which ones were already read or deleted.
    op.execute(f"DELETE FROM notifications WHERE kind = '{NEW_KIND}'")
    op.drop_constraint(CONSTRAINT, "notifications", type_="check")
    op.create_check_constraint(CONSTRAINT, "notifications", _kind_check(OLD_KINDS))
