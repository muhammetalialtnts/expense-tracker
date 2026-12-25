import uuid
from datetime import date, datetime
from enum import StrEnum

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.household import DISPLAY_NAME_MAX_LENGTH

KIND_MAX_LENGTH = 30
EVENT_KEY_MAX_LENGTH = 150
SUBJECT_MAX_LENGTH = 100


class NotificationKind(StrEnum):
    BUDGET_ALMOST_USED = "budget_almost_used"
    BUDGET_LIMIT_REACHED = "budget_limit_reached"
    BUDGET_EXCEEDED = "budget_exceeded"
    PAYMENT_DUE = "payment_due"
    PAYMENT_POSTED = "payment_posted"
    SUBSCRIPTION_SUMMARY = "subscription_summary"
    SUBSCRIPTION_RENEWAL = "subscription_renewal"
    PRICE_CHANGED = "price_changed"
    HOUSEHOLD_PAYMENT_RECEIVED = "household_payment_received"
    HOUSEHOLD_PAYMENT_SENT = "household_payment_sent"
    HOUSEHOLD_EXPENSE_SHARED = "household_expense_shared"
    HOUSEHOLD_MEMBER_JOINED = "household_member_joined"
    PRODUCT_PRICE_DROPPED = "product_price_dropped"


class Notification(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Something that happened, with the facts as they were then. The frontend writes the text."""

    __tablename__ = "notifications"
    __table_args__ = (
        # The same event notifies once, also after its notification was deleted.
        UniqueConstraint("user_id", "event_key"),
        CheckConstraint("amount_minor > 0", name="amount_positive"),
        CheckConstraint("limit_minor > 0", name="limit_positive"),
        CheckConstraint(
            "kind = 'household_member_joined'"
            " OR (amount_minor IS NOT NULL AND currency IS NOT NULL)",
            name="has_amount",
        ),
        CheckConstraint("currency ~ '^[A-Z]{3}$'", name="currency_iso"),
        Index("ix_notifications_user_id_created_at", "user_id", "created_at"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    event_key: Mapped[str] = mapped_column(String(EVENT_KEY_MAX_LENGTH))
    kind: Mapped[NotificationKind] = mapped_column(
        Enum(
            NotificationKind,
            native_enum=False,
            create_constraint=True,
            length=KIND_MAX_LENGTH,
            values_callable=lambda members: [member.value for member in members],
            name="kind",
        )
    )
    # What to link to; the notification outlives it.
    budget_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("budgets.id", ondelete="SET NULL"), index=True
    )
    recurring_payment_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("recurring_payments.id", ondelete="SET NULL"), index=True
    )
    # Household news disappears with what it is about: a deleted payment must not ask to be added.
    household_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("households.id", ondelete="CASCADE"), index=True
    )
    household_settlement_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("household_settlements.id", ondelete="CASCADE"), index=True
    )
    shared_expense_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("shared_expenses.id", ondelete="CASCADE"), index=True
    )
    # The budget's category, the payment's or product's name, a shared expense's description or the
    # household's name; a subscription summary has none.
    subject: Mapped[str | None] = mapped_column(String(SUBJECT_MAX_LENGTH))
    # The household member who did it.
    actor_name: Mapped[str | None] = mapped_column(String(DISPLAY_NAME_MAX_LENGTH))
    # Spent so far for a budget, paid or to pay for a payment, the month's total for a summary,
    # what the subscription pays for a price change, the user's share of a shared expense, a
    # product's new price. Someone joining has no amount and no currency.
    amount_minor: Mapped[int | None] = mapped_column(BigInteger)
    # A budget's limit, including what last month carried over; a price change's new price; a
    # shared expense's total; a product's price before.
    limit_minor: Mapped[int | None] = mapped_column(BigInteger)
    currency: Mapped[str | None] = mapped_column(String(3))
    # The payment's due date, the first day of the month a budget or summary covers, or the day the
    # catalogue's prices were checked for a price change. For household news and a
    # cheaper product, the day it happened.
    event_date: Mapped[date] = mapped_column(Date)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # When it went into the daily email; it never goes into a second one.
    emailed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Deleted notifications stay as hidden rows, or their event would notify again.
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
