from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.user_session import UserSession

EMAIL_MAX_LENGTH = 320
NAME_MAX_LENGTH = 100
PASSWORD_HASH_MAX_LENGTH = 255
TIMEZONE_MAX_LENGTH = 64
DEFAULT_CURRENCY = "USD"
DEFAULT_TIMEZONE = "UTC"


class User(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "users"
    __table_args__ = (
        # Emails are stored lower-cased, so a plain unique constraint is case-insensitive.
        CheckConstraint("email = lower(email)", name="email_lowercase"),
        CheckConstraint("default_currency ~ '^[A-Z]{3}$'", name="default_currency_iso"),
    )

    email: Mapped[str] = mapped_column(String(EMAIL_MAX_LENGTH), unique=True)
    password_hash: Mapped[str] = mapped_column(String(PASSWORD_HASH_MAX_LENGTH))
    name: Mapped[str] = mapped_column(String(NAME_MAX_LENGTH))
    default_currency: Mapped[str] = mapped_column(String(3), server_default=DEFAULT_CURRENCY)
    timezone: Mapped[str] = mapped_column(
        String(TIMEZONE_MAX_LENGTH), server_default=DEFAULT_TIMEZONE
    )
    # Null until the user finishes or skips the first-time setup; set once, never cleared.
    setup_completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), default=None
    )

    # When the user agreed to AI features, which send data to the provider. Null: they are off.
    ai_enabled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)

    @property
    def has_ai_enabled(self) -> bool:
        return self.ai_enabled_at is not None

    @property
    def needs_setup(self) -> bool:
        return self.setup_completed_at is None

    sessions: Mapped[list[UserSession]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
