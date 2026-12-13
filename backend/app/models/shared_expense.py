"""What a household records about money: split expenses and the settlements between members.

A shared expense keeps its own copy of the amount, currency and date, so the household's history
and balances do not depend on the payer's transaction. While the payer is an active member the
service keeps the copy equal to the transaction; once they leave or delete their account the
link (`transaction_id`) is cleared and the expense stays as a fixed record. Nothing here holds the
payer's account, category, payee or note: members must never see those.
"""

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
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

DESCRIPTION_MAX_LENGTH = 100
SPLIT_MODE_MAX_LENGTH = 10


class SplitMode(StrEnum):
    EQUAL = "equal"
    EXACT = "exact"


class SharedExpense(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "shared_expenses"
    __table_args__ = (
        CheckConstraint("amount_minor > 0", name="amount_positive"),
        CheckConstraint("currency ~ '^[A-Z]{3}$'", name="currency_iso"),
        Index("ix_shared_expenses_household_id_occurred_on", "household_id", "occurred_on"),
    )

    household_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("households.id", ondelete="CASCADE"))
    # One split per transaction. SET NULL (not CASCADE): deleting the payer's account must not
    # erase what others already paid back; deleting the transaction itself removes the split in
    # the service. NULL means the expense is now a fixed record.
    transaction_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("transactions.id", ondelete="SET NULL"), unique=True
    )
    payer_member_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("household_members.id", ondelete="CASCADE"), index=True
    )
    split_mode: Mapped[SplitMode] = mapped_column(
        Enum(
            SplitMode,
            native_enum=False,
            create_constraint=True,
            length=SPLIT_MODE_MAX_LENGTH,
            values_callable=lambda members: [member.value for member in members],
            name="split_mode",
        )
    )
    description: Mapped[str] = mapped_column(String(DESCRIPTION_MAX_LENGTH))
    amount_minor: Mapped[int] = mapped_column(BigInteger)
    currency: Mapped[str] = mapped_column(String(3))
    occurred_on: Mapped[date] = mapped_column(Date)


class SharedExpenseShare(UUIDPrimaryKeyMixin, Base):
    """What one member owes of an expense. The shares of an expense add up to its amount."""

    __tablename__ = "shared_expense_shares"
    __table_args__ = (
        CheckConstraint("amount_minor >= 0", name="amount_not_negative"),
        UniqueConstraint("shared_expense_id", "member_id"),
    )

    shared_expense_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("shared_expenses.id", ondelete="CASCADE")
    )
    member_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("household_members.id", ondelete="CASCADE"), index=True
    )
    amount_minor: Mapped[int] = mapped_column(BigInteger)


class HouseholdSettlement(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Money one member handed to another outside the app.

    Each of the two can have it in an account of theirs, as a transaction only they can see.
    Deleting that transaction keeps the settlement and only clears the link."""

    __tablename__ = "household_settlements"
    __table_args__ = (
        CheckConstraint("amount_minor > 0", name="amount_positive"),
        CheckConstraint("currency ~ '^[A-Z]{3}$'", name="currency_iso"),
        CheckConstraint("from_member_id <> to_member_id", name="different_members"),
        Index("ix_household_settlements_household_id_occurred_on", "household_id", "occurred_on"),
    )

    household_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("households.id", ondelete="CASCADE"))
    from_member_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("household_members.id", ondelete="CASCADE"), index=True
    )
    to_member_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("household_members.id", ondelete="CASCADE"), index=True
    )
    recorded_by_member_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("household_members.id", ondelete="CASCADE")
    )
    # The payer's expense and the receiver's repayment, once each has put it in an account.
    from_transaction_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("transactions.id", ondelete="SET NULL"), unique=True
    )
    to_transaction_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("transactions.id", ondelete="SET NULL"), unique=True
    )
    amount_minor: Mapped[int] = mapped_column(BigInteger)
    currency: Mapped[str] = mapped_column(String(3))
    occurred_on: Mapped[date] = mapped_column(Date)
