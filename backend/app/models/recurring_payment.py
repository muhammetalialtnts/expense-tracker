import uuid
from datetime import date
from enum import StrEnum

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    Enum,
    ForeignKey,
    Index,
    String,
    false,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.domain.schedule import MAX_INTERVAL, Frequency
from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.transaction import PAYEE_MAX_LENGTH

RECURRING_NAME_MAX_LENGTH = 100
ENUM_MAX_LENGTH = 10
CATALOGUE_ID_MAX_LENGTH = 50


class RecurringType(StrEnum):
    EXPENSE = "expense"
    INCOME = "income"


class RecurringStatus(StrEnum):
    """`ended` means the schedule has no due date left (past its end date)."""

    ACTIVE = "active"
    PAUSED = "paused"
    ENDED = "ended"


def _string_enum[E: StrEnum](enum: type[E], name: str) -> Enum:
    return Enum(
        enum,
        native_enum=False,
        create_constraint=True,
        length=ENUM_MAX_LENGTH,
        values_callable=lambda members: [member.value for member in members],
        name=name,
    )


class RecurringPayment(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """A bill or income that repeats on a schedule (see `app/domain/schedule.py`)."""

    __tablename__ = "recurring_payments"
    __table_args__ = (
        CheckConstraint("amount_minor > 0", name="amount_positive"),
        CheckConstraint("currency ~ '^[A-Z]{3}$'", name="currency_iso"),
        CheckConstraint(f"interval BETWEEN 1 AND {MAX_INTERVAL}", name="interval_range"),
        CheckConstraint("end_date IS NULL OR end_date >= start_date", name="end_after_start"),
        CheckConstraint("char_length(btrim(name)) > 0", name="name_not_blank"),
        # Ended ⇔ nothing left to pay.
        CheckConstraint("(status = 'ended') = (next_due_date IS NULL)", name="ended_has_no_due"),
        CheckConstraint(
            "(catalogue_service_id IS NULL) = (catalogue_plan_id IS NULL)"
            " AND (is_subscription OR catalogue_service_id IS NULL)",
            name="catalogue_ids",
        ),
        # The job looks up active payments that are due.
        Index("ix_recurring_payments_status_next_due_date", "status", "next_due_date"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    # Default NO ACTION, like transactions: deleting a user cascades, while the account and
    # category services refuse to delete what a recurring payment still uses.
    account_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("accounts.id"), index=True)
    category_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("categories.id"), index=True)
    name: Mapped[str] = mapped_column(String(RECURRING_NAME_MAX_LENGTH))
    type: Mapped[RecurringType] = mapped_column(_string_enum(RecurringType, "type"))
    amount_minor: Mapped[int] = mapped_column(BigInteger)
    currency: Mapped[str] = mapped_column(String(3))
    payee: Mapped[str | None] = mapped_column(String(PAYEE_MAX_LENGTH))
    frequency: Mapped[Frequency] = mapped_column(_string_enum(Frequency, "frequency"))
    interval: Mapped[int]
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date | None] = mapped_column(Date)
    next_due_date: Mapped[date | None] = mapped_column(Date)
    auto_post: Mapped[bool] = mapped_column(Boolean)
    status: Mapped[RecurringStatus] = mapped_column(_string_enum(RecurringStatus, "status"))
    is_subscription: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    # Ids from the catalogue in the code (`app/modules/subscriptions/catalogue.py`), so no FK.
    catalogue_service_id: Mapped[str | None] = mapped_column(String(CATALOGUE_ID_MAX_LENGTH))
    catalogue_plan_id: Mapped[str | None] = mapped_column(String(CATALOGUE_ID_MAX_LENGTH))
