import uuid
from typing import Any

from sqlalchemy import CheckConstraint, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

SHA256_HEX_LENGTH = 64
RECEIPT_TEXT_MAX_LENGTH = 4000


class ReceiptReading(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """What the AI read from a receipt picture, found again by the hash of the picture's bytes.

    The file itself is never stored here. Reading the same picture again reuses this row instead of
    asking the AI again, and the search by meaning finds the text of an attached receipt here."""

    __tablename__ = "receipt_readings"
    __table_args__ = (
        UniqueConstraint("user_id", "content_sha256"),
        CheckConstraint(f"char_length(content_sha256) = {SHA256_HEX_LENGTH}", name="sha256_length"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    content_sha256: Mapped[str] = mapped_column(String(SHA256_HEX_LENGTH))
    # The receipt's plain text (shop, items), bounded.
    text: Mapped[str] = mapped_column(Text)
    # The model's answer as it came, so it can be turned into a suggestion again later.
    # `Any`: JSON from outside, validated again whenever it is used.
    suggestion: Mapped[dict[str, Any]] = mapped_column(JSONB)
