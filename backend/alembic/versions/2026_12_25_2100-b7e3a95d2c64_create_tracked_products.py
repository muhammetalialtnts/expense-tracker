"""Create tracked_products

Revision ID: b7e3a95d2c64
Revises: f2b8d6a49c13
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b7e3a95d2c64"
down_revision: str | None = "f2b8d6a49c13"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _created_or_updated(name: str) -> sa.Column[sa.DateTime]:
    return sa.Column(
        name, sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
    )


def upgrade() -> None:
    op.create_table(
        "tracked_products",
        sa.Column("id", sa.Uuid(), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("shop", sa.String(length=30), nullable=False),
        sa.Column("url", sa.String(length=500), nullable=False),
        sa.Column("name", sa.String(length=300), nullable=False),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column("price_minor", sa.BigInteger(), nullable=False),
        sa.Column("added_price_minor", sa.BigInteger(), nullable=False),
        sa.Column("lowest_price_minor", sa.BigInteger(), nullable=False),
        sa.Column("is_in_stock", sa.Boolean(), nullable=False),
        sa.Column("checked_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("is_readable", sa.Boolean(), nullable=False),
        _created_or_updated("created_at"),
        _created_or_updated("updated_at"),
        sa.CheckConstraint(
            "currency ~ '^[A-Z]{3}$'", name=op.f("ck_tracked_products_currency_iso")
        ),
        sa.CheckConstraint(
            "lowest_price_minor > 0 AND lowest_price_minor <= price_minor "
            "AND lowest_price_minor <= added_price_minor",
            name=op.f("ck_tracked_products_prices_in_order"),
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_tracked_products_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_tracked_products")),
        sa.UniqueConstraint("user_id", "url", name=op.f("uq_tracked_products_user_id_url")),
    )
    op.execute("ALTER TABLE tracked_products ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("tracked_products")
