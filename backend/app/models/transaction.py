import uuid
from datetime import date
from enum import StrEnum

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Date,
    Enum,
    ForeignKey,
    Index,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

PAYEE_MAX_LENGTH = 100
NOTE_MAX_LENGTH = 1000
ENTRY_TYPE_MAX_LENGTH = 15


class EntryType(StrEnum):
    """What one row does to its account. The API's `transfer` is a TRANSFER_OUT row on the source
    account plus a TRANSFER_IN row on the destination, sharing `transfer_group_id`.

    A REPAYMENT is money a household member paid back: it raises the account's balance but is not
    income, because it is the user's own money coming back."""

    EXPENSE = "expense"
    INCOME = "income"
    TRANSFER_OUT = "transfer_out"
    TRANSFER_IN = "transfer_in"
    REPAYMENT = "repayment"


INFLOW_TYPES = (EntryType.INCOME, EntryType.TRANSFER_IN, EntryType.REPAYMENT)
TRANSFER_TYPES = (EntryType.TRANSFER_OUT, EntryType.TRANSFER_IN)


class Transaction(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "transactions"
    __table_args__ = (
        # Amounts are positive; the direction comes from `type`.
        CheckConstraint("amount_minor > 0", name="amount_positive"),
        CheckConstraint("currency ~ '^[A-Z]{3}$'", name="currency_iso"),
        # Transfer rows have a group; expenses and income have a category.
        CheckConstraint(
            "(type IN ('transfer_out', 'transfer_in')) = (transfer_group_id IS NOT NULL)",
            name="transfer_has_group",
        ),
        CheckConstraint(
            "(type IN ('expense', 'income')) = (category_id IS NOT NULL)",
            name="category_only_when_counted",
        ),
        # A recurring payment's occurrence is posted at most once (the job retries safely).
        UniqueConstraint("recurring_payment_id", "occurrence_date"),
        # The list's default order (newest first) per user.
        Index("ix_transactions_user_id_occurred_on", "user_id", "occurred_on"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    # Default NO ACTION (end-of-statement check): the services refuse to delete an account or
    # category that still has transactions, while deleting a user cascades through everything.
    account_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("accounts.id"), index=True)
    category_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("categories.id"), index=True)
    type: Mapped[EntryType] = mapped_column(
        Enum(
            EntryType,
            native_enum=False,
            create_constraint=True,
            length=ENTRY_TYPE_MAX_LENGTH,
            values_callable=lambda members: [member.value for member in members],
            name="type",
        )
    )
    amount_minor: Mapped[int] = mapped_column(BigInteger)
    currency: Mapped[str] = mapped_column(String(3))
    occurred_on: Mapped[date] = mapped_column(Date)
    payee: Mapped[str | None] = mapped_column(String(PAYEE_MAX_LENGTH))
    note: Mapped[str | None] = mapped_column(Text)
    transfer_group_id: Mapped[uuid.UUID | None] = mapped_column(index=True)
    # Set when the transaction pays an occurrence of a recurring payment. Deleting the recurring
    # payment keeps its transactions (they are history): the link is cleared, while
    # `occurrence_date` stays as a record of which occurrence it paid.
    recurring_payment_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("recurring_payments.id", ondelete="SET NULL")
    )
    occurrence_date: Mapped[date | None] = mapped_column(Date)
