"""Database access for tracked products. Every query is scoped to one user, except the two for the
daily job at the end."""

import uuid
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import TrackedProduct, User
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


async def list_links_to_read(session: AsyncSession, moment: datetime) -> list[tuple[str, str]]:
    """The shop and URL of every product last checked before `moment`, the longest ago first. One
    that several users follow is listed once."""
    last_checked = func.min(TrackedProduct.checked_at)
    statement = (
        select(TrackedProduct.shop, TrackedProduct.url)
        .group_by(TrackedProduct.shop, TrackedProduct.url)
        .having(last_checked <= moment)
        .order_by(last_checked, TrackedProduct.url)
    )
    return [(shop, url) for shop, url in await session.execute(statement)]


async def lock_products_with_url(
    session: AsyncSession, url: str
) -> list[tuple[TrackedProduct, str]]:
    """Everyone's, each with its owner's time zone."""
    statement = (
        select(TrackedProduct, User.timezone)
        .join(User, User.id == TrackedProduct.user_id)
        .where(TrackedProduct.url == url)
        .order_by(TrackedProduct.id)
        .with_for_update(of=TrackedProduct)
    )
    return [(product, timezone) for product, timezone in await session.execute(statement)]
