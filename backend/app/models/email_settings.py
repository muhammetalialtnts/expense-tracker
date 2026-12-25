import secrets
import uuid
from datetime import date, datetime

from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, String, false
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin

EMAIL_LANGUAGE_MAX_LENGTH = 2
SHA256_HEX_LENGTH = 64
UNSUBSCRIBE_TOKEN_BYTES = 32
UNSUBSCRIBE_TOKEN_MAX_LENGTH = 64


def _new_unsubscribe_token() -> str:
    return secrets.token_urlsafe(UNSUBSCRIBE_TOKEN_BYTES)


class EmailSettings(TimestampMixin, Base):
    """Whether a user wants notifications by email. There is no row until they first ask for it."""

    __tablename__ = "email_settings"
    __table_args__ = (CheckConstraint("language IN ('en', 'tr')", name="language_known"),)

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    # Null: the user turned the emails off.
    enabled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    language: Mapped[str] = mapped_column(String(EMAIL_LANGUAGE_MAX_LENGTH))
    # Null until the user opened the link sent to their address: it may not be theirs.
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    confirm_token_hash: Mapped[str | None] = mapped_column(String(SHA256_HEX_LENGTH), unique=True)
    confirm_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Kept as it is, because every email repeats it. All it can do is turn the emails off.
    unsubscribe_token: Mapped[str] = mapped_column(
        String(UNSUBSCRIBE_TOKEN_MAX_LENGTH), unique=True, default=_new_unsubscribe_token
    )
    # The day (in the user's time zone) of the last daily email: there is at most one a day.
    last_emailed_on: Mapped[date | None] = mapped_column(Date)
    # Sending expenses to the AI provider every morning, without being asked each time, needs a yes
    # of its own. Turning the emails or the AI features off takes it back.
    has_ai_explanations: Mapped[bool] = mapped_column(default=False, server_default=false())

    @property
    def is_enabled(self) -> bool:
        return self.enabled_at is not None

    @property
    def is_confirmed(self) -> bool:
        return self.confirmed_at is not None
