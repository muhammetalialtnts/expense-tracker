import uuid

from sqlalchemy import CheckConstraint, ForeignKey, LargeBinary, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin

MODEL_NAME_MAX_LENGTH = 100
SHA256_HEX_LENGTH = 64


class SearchDocument(TimestampMixin, Base):
    """The meaning of one transaction as numbers, for the search by meaning. The text it was made
    from is not stored, only its hash, which tells when the transaction has changed."""

    __tablename__ = "search_documents"
    __table_args__ = (
        CheckConstraint(f"char_length(content_hash) = {SHA256_HEX_LENGTH}", name="hash_length"),
    )

    transaction_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("transactions.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    content_hash: Mapped[str] = mapped_column(String(SHA256_HEX_LENGTH))
    # Vectors of different models can't be compared.
    model: Mapped[str] = mapped_column(String(MODEL_NAME_MAX_LENGTH))
    # 32-bit floats, one after the other (there is no pgvector to rely on).
    embedding: Mapped[bytes] = mapped_column(LargeBinary)
