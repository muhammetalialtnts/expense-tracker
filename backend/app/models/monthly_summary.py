import uuid
from datetime import date

from sqlalchemy import CheckConstraint, Date, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

SUMMARY_LANGUAGE_MAX_LENGTH = 2


class MonthlySummary(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """The AI's few sentences about one month, in one language. `created_at` is when it was
    written; writing again replaces the text and that time."""

    __tablename__ = "monthly_summaries"
    __table_args__ = (
        UniqueConstraint("user_id", "month", "language"),
        CheckConstraint("EXTRACT(DAY FROM month) = 1", name="month_first_day"),
        CheckConstraint("language IN ('en', 'tr')", name="language_known"),
        CheckConstraint("char_length(btrim(text)) > 0", name="text_not_blank"),
    )

    # Unique index above starts with user_id, so no extra index is needed for lookups by user.
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    # The first day of the month the summary is about.
    month: Mapped[date] = mapped_column(Date)
    language: Mapped[str] = mapped_column(String(SUMMARY_LANGUAGE_MAX_LENGTH))
    text: Mapped[str] = mapped_column(Text)
