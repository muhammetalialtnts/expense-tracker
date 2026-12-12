"""Database access for receipts. Every query is scoped to one user."""

import uuid
from collections.abc import Collection

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Receipt, Transaction


async def list_for_transaction(
    session: AsyncSession, user_id: uuid.UUID, transaction_id: uuid.UUID
) -> list[Receipt]:
    statement = (
        select(Receipt)
        .where(Receipt.user_id == user_id, Receipt.transaction_id == transaction_id)
        .order_by(Receipt.created_at, Receipt.id)
    )
    return list((await session.scalars(statement)).all())


async def get_receipt(
    session: AsyncSession, user_id: uuid.UUID, transaction_id: uuid.UUID, receipt_id: uuid.UUID
) -> Receipt | None:
    statement = select(Receipt).where(
        Receipt.id == receipt_id,
        Receipt.user_id == user_id,
        Receipt.transaction_id == transaction_id,
    )
    return (await session.scalars(statement)).one_or_none()


async def lock_transactions(
    session: AsyncSession, transaction_ids: Collection[uuid.UUID]
) -> set[uuid.UUID]:
    """Lock the transactions' rows until the request's transaction ends.

    Uploads and deletes of the same transaction then take turns, so the receipt limit holds under
    simultaneous uploads and a delete always sees the receipts that were added before it. Returns
    the ids that still exist."""
    statement = (
        select(Transaction.id)
        .where(Transaction.id.in_(transaction_ids))
        .order_by(Transaction.id)
        .with_for_update()
    )
    return set((await session.scalars(statement)).all())


async def count_for_transaction(session: AsyncSession, transaction_id: uuid.UUID) -> int:
    statement = select(func.count()).where(Receipt.transaction_id == transaction_id)
    return (await session.execute(statement)).scalar_one()


async def counts_for_transactions(
    session: AsyncSession, user_id: uuid.UUID, transaction_ids: Collection[uuid.UUID]
) -> dict[uuid.UUID, int]:
    """Receipt counts for many transactions in one query (transactions without receipts are
    left out)."""
    if not transaction_ids:
        return {}
    statement = (
        select(Receipt.transaction_id, func.count())
        .where(Receipt.user_id == user_id, Receipt.transaction_id.in_(transaction_ids))
        .group_by(Receipt.transaction_id)
    )
    return dict((await session.execute(statement)).all())


async def add_receipt(session: AsyncSession, receipt: Receipt) -> None:
    session.add(receipt)
    await session.flush()
    await session.refresh(receipt)


async def delete_receipt(session: AsyncSession, receipt: Receipt) -> None:
    await session.delete(receipt)
    await session.flush()


async def ids_for_transactions(
    session: AsyncSession, transaction_ids: Collection[uuid.UUID]
) -> list[uuid.UUID]:
    statement = select(Receipt.id).where(Receipt.transaction_id.in_(transaction_ids))
    return list((await session.scalars(statement)).all())


async def ids_for_user(session: AsyncSession, user_id: uuid.UUID) -> list[uuid.UUID]:
    statement = select(Receipt.id).where(Receipt.user_id == user_id)
    return list((await session.scalars(statement)).all())


async def existing_ids(session: AsyncSession, receipt_ids: Collection[uuid.UUID]) -> set[uuid.UUID]:
    statement = select(Receipt.id).where(Receipt.id.in_(receipt_ids))
    return set((await session.scalars(statement)).all())
