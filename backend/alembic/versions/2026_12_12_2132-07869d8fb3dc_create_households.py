"""create households

Revision ID: 07869d8fb3dc
Revises: d5e8a2b7c3f1
Create Date: 2026-12-12 21:32:17.851935

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "07869d8fb3dc"
down_revision: str | Sequence[str] | None = "d5e8a2b7c3f1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "households",
        sa.Column("name", sa.String(length=100), nullable=False),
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
        sa.PrimaryKeyConstraint("id", name=op.f("pk_households")),
    )
    op.create_table(
        "household_members",
        sa.Column("household_id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=True),
        sa.Column("display_name", sa.String(length=100), nullable=False),
        sa.Column("joined_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("left_at", sa.DateTime(timezone=True), nullable=True),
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
        sa.ForeignKeyConstraint(
            ["household_id"],
            ["households.id"],
            name=op.f("fk_household_members_household_id_households"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_household_members_user_id_users"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_household_members")),
        sa.UniqueConstraint(
            "household_id", "user_id", name=op.f("uq_household_members_household_id_user_id")
        ),
    )
    op.create_index(
        op.f("ix_household_members_household_id"),
        "household_members",
        ["household_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_household_members_user_id"), "household_members", ["user_id"], unique=False
    )
    op.create_table(
        "household_invites",
        sa.Column("household_id", sa.Uuid(), nullable=False),
        sa.Column("invited_by_member_id", sa.Uuid(), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.CheckConstraint(
            "char_length(token_hash) = 64", name=op.f("ck_household_invites_token_hash_length")
        ),
        sa.ForeignKeyConstraint(
            ["household_id"],
            ["households.id"],
            name=op.f("fk_household_invites_household_id_households"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["invited_by_member_id"],
            ["household_members.id"],
            name=op.f("fk_household_invites_invited_by_member_id_household_members"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_household_invites")),
        sa.UniqueConstraint("token_hash", name=op.f("uq_household_invites_token_hash")),
    )
    op.create_index(
        "ix_household_invites_household_id_created_at",
        "household_invites",
        ["household_id", "created_at"],
        unique=False,
    )
    op.create_table(
        "household_settlements",
        sa.Column("household_id", sa.Uuid(), nullable=False),
        sa.Column("from_member_id", sa.Uuid(), nullable=False),
        sa.Column("to_member_id", sa.Uuid(), nullable=False),
        sa.Column("recorded_by_member_id", sa.Uuid(), nullable=False),
        sa.Column("amount_minor", sa.BigInteger(), nullable=False),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column("occurred_on", sa.Date(), nullable=False),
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
        sa.CheckConstraint(
            "currency ~ '^[A-Z]{3}$'", name=op.f("ck_household_settlements_currency_iso")
        ),
        sa.CheckConstraint(
            "amount_minor > 0", name=op.f("ck_household_settlements_amount_positive")
        ),
        sa.CheckConstraint(
            "from_member_id <> to_member_id",
            name=op.f("ck_household_settlements_different_members"),
        ),
        sa.ForeignKeyConstraint(
            ["from_member_id"],
            ["household_members.id"],
            name=op.f("fk_household_settlements_from_member_id_household_members"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["household_id"],
            ["households.id"],
            name=op.f("fk_household_settlements_household_id_households"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["recorded_by_member_id"],
            ["household_members.id"],
            name=op.f("fk_household_settlements_recorded_by_member_id_household_members"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["to_member_id"],
            ["household_members.id"],
            name=op.f("fk_household_settlements_to_member_id_household_members"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_household_settlements")),
    )
    op.create_index(
        op.f("ix_household_settlements_from_member_id"),
        "household_settlements",
        ["from_member_id"],
        unique=False,
    )
    op.create_index(
        "ix_household_settlements_household_id_occurred_on",
        "household_settlements",
        ["household_id", "occurred_on"],
        unique=False,
    )
    op.create_index(
        op.f("ix_household_settlements_to_member_id"),
        "household_settlements",
        ["to_member_id"],
        unique=False,
    )
    op.create_table(
        "shared_expenses",
        sa.Column("household_id", sa.Uuid(), nullable=False),
        sa.Column("transaction_id", sa.Uuid(), nullable=True),
        sa.Column("payer_member_id", sa.Uuid(), nullable=False),
        sa.Column(
            "split_mode",
            sa.Enum(
                "equal",
                "exact",
                name="split_mode",
                native_enum=False,
                create_constraint=True,
                length=10,
            ),
            nullable=False,
        ),
        sa.Column("description", sa.String(length=100), nullable=False),
        sa.Column("amount_minor", sa.BigInteger(), nullable=False),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column("occurred_on", sa.Date(), nullable=False),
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
        sa.CheckConstraint("currency ~ '^[A-Z]{3}$'", name=op.f("ck_shared_expenses_currency_iso")),
        sa.CheckConstraint("amount_minor > 0", name=op.f("ck_shared_expenses_amount_positive")),
        sa.ForeignKeyConstraint(
            ["household_id"],
            ["households.id"],
            name=op.f("fk_shared_expenses_household_id_households"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["payer_member_id"],
            ["household_members.id"],
            name=op.f("fk_shared_expenses_payer_member_id_household_members"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["transaction_id"],
            ["transactions.id"],
            name=op.f("fk_shared_expenses_transaction_id_transactions"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_shared_expenses")),
        sa.UniqueConstraint("transaction_id", name=op.f("uq_shared_expenses_transaction_id")),
    )
    op.create_index(
        "ix_shared_expenses_household_id_occurred_on",
        "shared_expenses",
        ["household_id", "occurred_on"],
        unique=False,
    )
    op.create_index(
        op.f("ix_shared_expenses_payer_member_id"),
        "shared_expenses",
        ["payer_member_id"],
        unique=False,
    )
    op.create_table(
        "shared_expense_shares",
        sa.Column("shared_expense_id", sa.Uuid(), nullable=False),
        sa.Column("member_id", sa.Uuid(), nullable=False),
        sa.Column("amount_minor", sa.BigInteger(), nullable=False),
        sa.Column("id", sa.Uuid(), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.CheckConstraint(
            "amount_minor >= 0", name=op.f("ck_shared_expense_shares_amount_not_negative")
        ),
        sa.ForeignKeyConstraint(
            ["member_id"],
            ["household_members.id"],
            name=op.f("fk_shared_expense_shares_member_id_household_members"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["shared_expense_id"],
            ["shared_expenses.id"],
            name=op.f("fk_shared_expense_shares_shared_expense_id_shared_expenses"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_shared_expense_shares")),
        sa.UniqueConstraint(
            "shared_expense_id",
            "member_id",
            name=op.f("uq_shared_expense_shares_shared_expense_id_member_id"),
        ),
    )
    op.create_index(
        op.f("ix_shared_expense_shares_member_id"),
        "shared_expense_shares",
        ["member_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_shared_expense_shares_member_id"), table_name="shared_expense_shares")
    op.drop_table("shared_expense_shares")
    op.drop_index(op.f("ix_shared_expenses_payer_member_id"), table_name="shared_expenses")
    op.drop_index("ix_shared_expenses_household_id_occurred_on", table_name="shared_expenses")
    op.drop_table("shared_expenses")
    op.drop_index(op.f("ix_household_settlements_to_member_id"), table_name="household_settlements")
    op.drop_index(
        "ix_household_settlements_household_id_occurred_on", table_name="household_settlements"
    )
    op.drop_index(
        op.f("ix_household_settlements_from_member_id"), table_name="household_settlements"
    )
    op.drop_table("household_settlements")
    op.drop_index("ix_household_invites_household_id_created_at", table_name="household_invites")
    op.drop_table("household_invites")
    op.drop_index(op.f("ix_household_members_user_id"), table_name="household_members")
    op.drop_index(op.f("ix_household_members_household_id"), table_name="household_members")
    op.drop_table("household_members")
    op.drop_table("households")
