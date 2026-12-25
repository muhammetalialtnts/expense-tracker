"""Database access for tracked products. Every query is scoped to one user."""

import uuid
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import TrackedProduct
from app.modules.products.errors import ProductAlreadyTrackedError

_ONE_PER_LINK = "uq_tracked_products_user_id_url"


async def list_products(session: AsyncSession, user_id: uuid.UUID) -> list[TrackedProduct]:
    """Newest first."""
    statement = (
        select(TrackedProduct)
        .where(TrackedProduct.user_id == user_id)
        .order_by(TrackedProduct.created_at.desc(), TrackedProduct.id)
    )
    return list(await session.scalars(statement))


async def list_checked_before(
    session: AsyncSession, user_id: uuid.UUID, moment: datetime, *, limit: int
) -> list[TrackedProduct]:
    """Those whose price is oldest first."""
    statement = (
        select(TrackedProduct)
        .where(TrackedProduct.user_id == user_id, TrackedProduct.checked_at <= moment)
        .order_by(TrackedProduct.checked_at, TrackedProduct.id)
        .limit(limit)
    )
    return list(await session.scalars(statement))


async def count_products(session: AsyncSession, user_id: uuid.UUID) -> int:
    statement = select(func.count()).where(TrackedProduct.user_id == user_id)
    return (await session.execute(statement)).scalar_one()


async def is_tracked(session: AsyncSession, user_id: uuid.UUID, url: str) -> bool:
    statement = select(
        select(TrackedProduct.id)
        .where(TrackedProduct.user_id == user_id, TrackedProduct.url == url)
        .exists()
    )
    return bool((await session.execute(statement)).scalar_one())


async def get_product(
    session: AsyncSession, user_id: uuid.UUID, product_id: uuid.UUID
) -> TrackedProduct | None:
    statement = select(TrackedProduct).where(
        TrackedProduct.id == product_id, TrackedProduct.user_id == user_id
    )
    return (await session.scalars(statement)).one_or_none()


async def add_product(session: AsyncSession, product: TrackedProduct) -> None:
    try:
        # A savepoint, so adding the same link twice at once doesn't abort the transaction.
        async with session.begin_nested():
            session.add(product)
    except IntegrityError as exc:
        if _ONE_PER_LINK in str(exc.orig):
            raise ProductAlreadyTrackedError from exc
        raise
    await session.refresh(product)


async def delete_product(session: AsyncSession, product: TrackedProduct) -> None:
    await session.delete(product)
    await session.flush()
