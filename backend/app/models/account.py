import uuid
from enum import StrEnum

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Enum,
    ForeignKey,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

ACCOUNT_NAME_MAX_LENGTH = 100
ACCOUNT_TYPE_MAX_LENGTH = 20


class AccountType(StrEnum):
    CASH = "cash"
    BANK = "bank"
    CREDIT_CARD = "credit_card"
    SAVINGS = "savings"
    OTHER = "other"


class Account(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "accounts"
    __table_args__ = (
        # Names are unique per user so accounts can be told apart in pickers and reports.
        UniqueConstraint("user_id", "name"),
        CheckConstraint("currency ~ '^[A-Z]{3}$'", name="currency_iso"),
        CheckConstraint("char_length(btrim(name)) > 0", name="name_not_blank"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
    )
    name: Mapped[str] = mapped_column(String(ACCOUNT_NAME_MAX_LENGTH))
    # Stored as text with a CHECK constraint (not a native Postgres enum) so adding a type later
    # is a plain migration instead of an ALTER TYPE.
    type: Mapped[AccountType] = mapped_column(
        Enum(
            AccountType,
            native_enum=False,
            create_constraint=True,
            length=ACCOUNT_TYPE_MAX_LENGTH,
            values_callable=lambda members: [member.value for member in members],
            name="type",
        )
    )
    currency: Mapped[str] = mapped_column(String(3))
    # Minor units; may be negative (e.g. a credit card that starts with debt).
    opening_balance_minor: Mapped[int] = mapped_column(BigInteger, server_default="0")
    is_archived: Mapped[bool] = mapped_column(Boolean, server_default="false")
