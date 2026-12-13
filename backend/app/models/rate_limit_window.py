from datetime import datetime

from sqlalchemy import DateTime, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base

SHA256_HEX_LENGTH = 64


class RateLimitWindow(Base):
    """How often someone tried something lately, e.g. to sign in.

    Keyed by a hash of who it was, so no IP address is stored as such. The hash is the primary key
    (no separate id): every attempt is one upsert on it. Old rows are deleted along the way."""

    __tablename__ = "rate_limit_windows"

    key_hash: Mapped[str] = mapped_column(String(SHA256_HEX_LENGTH), primary_key=True)
    attempts: Mapped[int]
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
