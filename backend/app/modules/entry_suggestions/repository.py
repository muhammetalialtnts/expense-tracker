"""Database access for entry suggestions. Every query is scoped to one user."""

import uuid

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Account, Category, ReceiptReading

#: More than anyone has; keeps a prompt and a query bounded.
MAX_CHOICES = 300


async def list_active_accounts(session: AsyncSession, user_id: uuid.UUID) -> list[Account]:
    rows = await session.scalars(
        select(Account)
        .where(Account.user_id == user_id, Account.is_archived.is_(False))
        .order_by(Account.name, Account.id)
        .limit(MAX_CHOICES)
    )
    return list(rows)


async def list_categories(session: AsyncSession, user_id: uuid.UUID) -> list[Category]:
    rows = await session.scalars(
        select(Category)
        .where(Category.user_id == user_id)
        .order_by(Category.kind, Category.name, Category.id)
        .limit(MAX_CHOICES)
    )
    return list(rows)


async def get_reading(
    session: AsyncSession, user_id: uuid.UUID, content_sha256: str
) -> ReceiptReading | None:
    return await session.scalar(
        select(ReceiptReading).where(
            ReceiptReading.user_id == user_id, ReceiptReading.content_sha256 == content_sha256
        )
    )


async def save_reading(
    session: AsyncSession,
    user_id: uuid.UUID,
    content_sha256: str,
    *,
    text: str,
    suggestion: dict[str, object],
) -> None:
    """Keeps the first reading when two requests read the same picture at once."""
    await session.execute(
        insert(ReceiptReading)
        .values(user_id=user_id, content_sha256=content_sha256, text=text, suggestion=suggestion)
        .on_conflict_do_nothing(index_elements=["user_id", "content_sha256"])
    )


async def delete_readings(session: AsyncSession, user_id: uuid.UUID) -> None:
    """Forgets what was read from the user's receipts. The receipts themselves stay."""
    await session.execute(delete(ReceiptReading).where(ReceiptReading.user_id == user_id))
