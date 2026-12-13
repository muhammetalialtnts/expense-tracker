"""Link settlements to accounts, and add the repayment transaction type

Revision ID: e4a90c6b2f17
Revises: c5e81a7f3d42
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "e4a90c6b2f17"
down_revision: str | None = "c5e81a7f3d42"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_LINKS = ("from_transaction_id", "to_transaction_id")


def _replace_check(old: str, new: str, condition: str) -> None:
    op.drop_constraint(op.f(f"ck_transactions_{old}"), "transactions", type_="check")
    op.create_check_constraint(op.f(f"ck_transactions_{new}"), "transactions", condition)


def upgrade() -> None:
    _replace_check(
        "type",
        "type",
        "type IN ('expense', 'income', 'transfer_out', 'transfer_in', 'repayment')",
    )
    _replace_check(
        "category_unless_transfer",
        "category_only_when_counted",
        "(type IN ('expense', 'income')) = (category_id IS NOT NULL)",
    )
    for column in _LINKS:
        op.add_column("household_settlements", sa.Column(column, sa.Uuid(), nullable=True))
        op.create_unique_constraint(
            op.f(f"uq_household_settlements_{column}"), "household_settlements", [column]
        )
        op.create_foreign_key(
            op.f(f"fk_household_settlements_{column}_transactions"),
            "household_settlements",
            "transactions",
            [column],
            ["id"],
            ondelete="SET NULL",
        )


def downgrade() -> None:
    # Dropping a column drops its constraints too.
    for column in _LINKS:
        op.drop_column("household_settlements", column)
    # The old version can't hold repayments. Income would change people's statistics, so they go.
    op.execute("DELETE FROM transactions WHERE type = 'repayment'")
    _replace_check(
        "category_only_when_counted",
        "category_unless_transfer",
        "(type IN ('transfer_out', 'transfer_in')) = (category_id IS NULL)",
    )
    _replace_check("type", "type", "type IN ('expense', 'income', 'transfer_out', 'transfer_in')")
