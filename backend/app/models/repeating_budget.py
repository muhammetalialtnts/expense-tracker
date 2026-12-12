import uuid
from datetime import date

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    ForeignKey,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class RepeatingBudget(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """The limit a category's budget gets in every new month, until the user stops repeating it."""

    __tablename__ = "repeating_budgets"
    __table_args__ = (
        UniqueConstraint("user_id", "category_id"),
        CheckConstraint("amount_minor > 0", name="amount_positive"),
        CheckConstraint("currency ~ '^[A-Z]{3}$'", name="currency_iso"),
        CheckConstraint("EXTRACT(DAY FROM start_month) = 1", name="start_month_first_day"),
        CheckConstraint("EXTRACT(DAY FROM created_through) = 1", name="created_through_first_day"),
        CheckConstraint("created_through >= start_month", name="created_through_after_start"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    category_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("categories.id", ondelete="CASCADE"), index=True
    )
    amount_minor: Mapped[int] = mapped_column(BigInteger)
    currency: Mapped[str] = mapped_column(String(3))
    rollover: Mapped[bool] = mapped_column(Boolean)
    # The month of the budget that was set to repeat; earlier budgets are not part of it.
    start_month: Mapped[date] = mapped_column(Date)
    # The last month handled, so a month is created once and never again.
    created_through: Mapped[date] = mapped_column(Date)
