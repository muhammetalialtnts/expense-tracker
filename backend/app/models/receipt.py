import uuid

from sqlalchemy import BigInteger, CheckConstraint, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.domain.receipts import FILE_NAME_MAX_LENGTH
from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

CONTENT_TYPE_MAX_LENGTH = 30


class Receipt(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """A photo or PDF attached to a transaction. The bytes live in the receipts folder under this
    row's id (see `app/modules/receipts/storage.py`); the row is what makes the file visible."""

    __tablename__ = "receipts"
    __table_args__ = (CheckConstraint("size_bytes > 0", name="size_positive"),)

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    transaction_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("transactions.id", ondelete="CASCADE"), index=True
    )
    # Cleaned for display only; the file on disk is never named after it.
    file_name: Mapped[str] = mapped_column(String(FILE_NAME_MAX_LENGTH))
    # The type detected from the file's content, not the one the client claimed.
    content_type: Mapped[str] = mapped_column(String(CONTENT_TYPE_MAX_LENGTH))
    size_bytes: Mapped[int] = mapped_column(BigInteger)
    # Finds what the AI read from the file. Null for files from before this column, until read.
    content_sha256: Mapped[str | None] = mapped_column(String(64), index=True)
