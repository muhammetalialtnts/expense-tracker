import uuid
from datetime import date

from sqlalchemy import BigInteger, CheckConstraint, Date, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

GOAL_NAME_MAX_LENGTH = 100
GOAL_NOTE_MAX_LENGTH = 200


class SavingsGoal(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Something the user saves up for. The saved amount is the sum of its entries."""

    __tablename__ = "savings_goals"
    __table_args__ = (
        CheckConstraint("target_amount_minor > 0", name="target_positive"),
        CheckConstraint("currency ~ '^[A-Z]{3}$'", name="currency_iso"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(GOAL_NAME_MAX_LENGTH))
    target_amount_minor: Mapped[int] = mapped_column(BigInteger)
    currency: Mapped[str] = mapped_column(String(3))
    target_date: Mapped[date | None] = mapped_column(Date)


class SavingsGoalEntry(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Money put into (positive) or taken out of (negative) a goal, by hand.

    It is not linked to an account: no balance or transaction changes."""

    __tablename__ = "savings_goal_entries"
    __table_args__ = (CheckConstraint("amount_minor <> 0", name="amount_not_zero"),)

    goal_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("savings_goals.id", ondelete="CASCADE"), index=True
    )
    amount_minor: Mapped[int] = mapped_column(BigInteger)
    entry_date: Mapped[date] = mapped_column(Date)
    note: Mapped[str | None] = mapped_column(String(GOAL_NOTE_MAX_LENGTH))
