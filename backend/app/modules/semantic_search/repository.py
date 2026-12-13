"""Database access of the search by meaning. Every query is scoped to one user."""

import uuid
from collections.abc import Mapping, Sequence
from dataclasses import dataclass

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Receipt, ReceiptReading, SearchDocument, Transaction


@dataclass(frozen=True)
class NewDocument:
    transaction_id: uuid.UUID
    content_hash: str
    embedding: bytes


async def documents(
    session: AsyncSession, user_id: uuid.UUID, model: str
) -> Mapping[uuid.UUID, tuple[str, bytes]]:
    """Hash and vector by transaction."""
    rows = await session.execute(
        select(
            SearchDocument.transaction_id, SearchDocument.content_hash, SearchDocument.embedding
        ).where(SearchDocument.user_id == user_id, SearchDocument.model == model)
    )
    return {row.transaction_id: (row.content_hash, row.embedding) for row in rows}


async def save_documents(
    session: AsyncSession, user_id: uuid.UUID, model: str, new: Sequence[NewDocument]
) -> None:
    # A transaction may have been deleted while the AI was asked; the lock keeps the rest.
    existing = set(
        await session.scalars(
            select(Transaction.id)
            .where(Transaction.user_id == user_id)
            .where(Transaction.id.in_([item.transaction_id for item in new]))
            .with_for_update(read=True, key_share=True)
        )
    )
    values = [
        {
            "transaction_id": item.transaction_id,
            "user_id": user_id,
            "content_hash": item.content_hash,
            "model": model,
            "embedding": item.embedding,
        }
        for item in new
        if item.transaction_id in existing
    ]
    if not values:
        return
    statement = insert(SearchDocument).values(values)
    await session.execute(
        statement.on_conflict_do_update(
            index_elements=[SearchDocument.transaction_id],
            set_={
                "content_hash": statement.excluded.content_hash,
                "model": statement.excluded.model,
                "embedding": statement.excluded.embedding,
                "updated_at": func.now(),
            },
        )
    )


async def delete_documents(session: AsyncSession, user_id: uuid.UUID) -> None:
    await session.execute(delete(SearchDocument).where(SearchDocument.user_id == user_id))


async def receipt_texts(session: AsyncSession, user_id: uuid.UUID) -> dict[uuid.UUID, str]:
    """What was read from the receipts of each transaction."""
    rows = await session.execute(
        select(Receipt.transaction_id, ReceiptReading.text)
        .join(
            ReceiptReading,
            (ReceiptReading.content_sha256 == Receipt.content_sha256)
            & (ReceiptReading.user_id == Receipt.user_id),
        )
        .where(Receipt.user_id == user_id, ReceiptReading.text != "")
        .order_by(Receipt.created_at, Receipt.id)
    )
    texts: dict[uuid.UUID, str] = {}
    for transaction_id, text in rows:
        texts[transaction_id] = "\n".join(filter(None, [texts.get(transaction_id), text]))
    return texts


async def unread_receipts(session: AsyncSession, user_id: uuid.UUID) -> list[Receipt]:
    """Attached receipts the AI has not read yet, newest first."""
    is_read = (
        select(ReceiptReading.id)
        .where(
            ReceiptReading.user_id == Receipt.user_id,
            ReceiptReading.content_sha256 == Receipt.content_sha256,
        )
        .exists()
    )
    rows = await session.scalars(
        select(Receipt)
        .where(Receipt.user_id == user_id, ~is_read)
        .order_by(Receipt.created_at.desc(), Receipt.id)
    )
    return list(rows)
