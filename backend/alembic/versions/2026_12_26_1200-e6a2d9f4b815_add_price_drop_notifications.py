"""Notify when a tracked product gets cheaper

Revision ID: e6a2d9f4b815
Revises: d4f1c8b7a603
"""

from collections.abc import Sequence

from alembic import op

revision: str = "e6a2d9f4b815"
down_revision: str | None = "d4f1c8b7a603"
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
    "household_payment_received",
    "household_payment_sent",
    "household_expense_shared",
    "household_member_joined",
)
_NEW_KIND = "product_price_dropped"


def _replace_kinds(kinds: Sequence[str]) -> None:
    allowed = ", ".join(f"'{kind}'" for kind in kinds)
    op.drop_constraint(op.f("ck_notifications_kind"), "notifications", type_="check")
    op.create_check_constraint(
        op.f("ck_notifications_kind"), "notifications", f"kind IN ({allowed})"
    )


def upgrade() -> None:
    _replace_kinds([*_OLD_KINDS, _NEW_KIND])


def downgrade() -> None:
    # The old constraint would refuse these rows; they are only news about a price.
    op.execute(f"DELETE FROM notifications WHERE kind = '{_NEW_KIND}'")
    _replace_kinds(_OLD_KINDS)
