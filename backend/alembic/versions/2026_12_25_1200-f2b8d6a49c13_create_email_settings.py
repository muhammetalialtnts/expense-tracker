"""Create email_settings

Revision ID: f2b8d6a49c13
Revises: 9d3b5e71c8a4
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "f2b8d6a49c13"
down_revision: str | None = "9d3b5e71c8a4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _timestamp(name: str) -> sa.Column[sa.DateTime]:
    return sa.Column(
        name, sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
    )


def upgrade() -> None:
    op.create_table(
        "email_settings",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("enabled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("language", sa.String(length=2), nullable=False),
        sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("confirm_token_hash", sa.String(length=64), nullable=True),
        sa.Column("confirm_expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("unsubscribe_token", sa.String(length=64), nullable=False),
        _timestamp("created_at"),
        _timestamp("updated_at"),
        sa.CheckConstraint(
            "language IN ('en', 'tr')", name=op.f("ck_email_settings_language_known")
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_email_settings_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("user_id", name=op.f("pk_email_settings")),
        sa.UniqueConstraint(
            "confirm_token_hash", name=op.f("uq_email_settings_confirm_token_hash")
        ),
        sa.UniqueConstraint("unsubscribe_token", name=op.f("uq_email_settings_unsubscribe_token")),
    )
    op.execute("ALTER TABLE email_settings ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("email_settings")
