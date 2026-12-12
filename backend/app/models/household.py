"""Shared households: a group of people who split some of their expenses.

Everything a household records points to a *member* row, not to a user, so the history and the
balances survive when someone leaves or deletes their account. A member row keeps its display
name; its `user_id` becomes NULL when the user is deleted.
"""

import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

HOUSEHOLD_NAME_MAX_LENGTH = 100
DISPLAY_NAME_MAX_LENGTH = 100
# Hex-encoded SHA-256 of the invite token; the raw token is shown once, when it is created.
INVITE_TOKEN_HASH_LENGTH = 64


class Household(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "households"

    name: Mapped[str] = mapped_column(String(HOUSEHOLD_NAME_MAX_LENGTH))


class HouseholdMember(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """A person in a household. Active while `left_at` is NULL.

    A user has at most one row per household: joining again after leaving reactivates it, so the
    person's history stays in one place."""

    __tablename__ = "household_members"
    __table_args__ = (UniqueConstraint("household_id", "user_id"),)

    household_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("households.id", ondelete="CASCADE"), index=True
    )
    # NULL once the user deleted their account. Access is always checked through this column.
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), index=True
    )
    display_name: Mapped[str] = mapped_column(String(DISPLAY_NAME_MAX_LENGTH))
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    left_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class HouseholdInvite(UUIDPrimaryKeyMixin, Base):
    """A link that lets one person join. Only the token's hash is stored."""

    __tablename__ = "household_invites"
    __table_args__ = (
        CheckConstraint(
            f"char_length(token_hash) = {INVITE_TOKEN_HASH_LENGTH}", name="token_hash_length"
        ),
        Index("ix_household_invites_household_id_created_at", "household_id", "created_at"),
    )

    household_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("households.id", ondelete="CASCADE"))
    invited_by_member_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("household_members.id", ondelete="CASCADE")
    )
    token_hash: Mapped[str] = mapped_column(String(INVITE_TOKEN_HASH_LENGTH), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
