import uuid

from sqlalchemy import CheckConstraint, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

TAG_NAME_MAX_LENGTH = 30
# Case folding can turn one character into up to three (e.g. "ß" becomes "ss").
TAG_KEY_MAX_LENGTH = TAG_NAME_MAX_LENGTH * 3
MAX_TAGS_PER_TRANSACTION = 10


class Tag(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """A label the user puts on transactions. `name_key` is the folded name (see
    `app.domain.tags.tag_name_key`) and carries the per-user uniqueness."""

    __tablename__ = "tags"
    __table_args__ = (
        UniqueConstraint("user_id", "name_key"),
        CheckConstraint("char_length(btrim(name)) > 0", name="name_not_blank"),
        CheckConstraint("char_length(name_key) > 0", name="key_not_empty"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(TAG_NAME_MAX_LENGTH))
    name_key: Mapped[str] = mapped_column(String(TAG_KEY_MAX_LENGTH))


class TransactionTag(Base):
    """Links a transaction to a tag. Deleting either side only removes the link."""

    __tablename__ = "transaction_tags"

    transaction_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("transactions.id", ondelete="CASCADE"), primary_key=True
    )
    tag_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True, index=True
    )
