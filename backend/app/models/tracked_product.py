import uuid
from datetime import datetime

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

PRODUCT_NAME_MAX_LENGTH = 300
PRODUCT_URL_MAX_LENGTH = 500
SHOP_MAX_LENGTH = 30


class TrackedProduct(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """A product in an online shop whose price the user follows."""

    __tablename__ = "tracked_products"
    __table_args__ = (
        UniqueConstraint("user_id", "url"),
        CheckConstraint("currency ~ '^[A-Z]{3}$'", name="currency_iso"),
        CheckConstraint(
            "lowest_price_minor > 0 AND lowest_price_minor <= price_minor "
            "AND lowest_price_minor <= added_price_minor",
            name="prices_in_order",
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    shop: Mapped[str] = mapped_column(String(SHOP_MAX_LENGTH))
    url: Mapped[str] = mapped_column(String(PRODUCT_URL_MAX_LENGTH))
    name: Mapped[str] = mapped_column(String(PRODUCT_NAME_MAX_LENGTH))
    currency: Mapped[str] = mapped_column(String(3))
    # The last price that could be read.
    price_minor: Mapped[int] = mapped_column(BigInteger)
    added_price_minor: Mapped[int] = mapped_column(BigInteger)
    lowest_price_minor: Mapped[int] = mapped_column(BigInteger)
    is_in_stock: Mapped[bool]
    # The last attempt to read the price, and whether it worked.
    checked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    is_readable: Mapped[bool]
