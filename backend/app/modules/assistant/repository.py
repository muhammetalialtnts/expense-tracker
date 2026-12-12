"""Lookups by name for the tools: the model names categories and accounts, it never knows ids.
Every query is scoped to one user."""

import uuid
from collections.abc import Collection

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Account, Category, CategoryKind


async def find_category(
    session: AsyncSession, user_id: uuid.UUID, name: str, kind: CategoryKind
) -> Category | None:
    """The user's category of that kind with the name (ignoring case); top-level ones first."""
    statement = (
        select(Category)
        .where(
            Category.user_id == user_id,
            Category.kind == kind,
            func.lower(Category.name) == func.lower(name.strip()),
        )
        .order_by(Category.parent_id.is_not(None), Category.created_at)
        .limit(1)
    )
    return (await session.scalars(statement)).one_or_none()


async def find_account(session: AsyncSession, user_id: uuid.UUID, name: str) -> Account | None:
    """The user's account with the name (ignoring case). "Card" and "card" can both exist: the
    exact spelling comes first."""
    wanted = name.strip()
    statement = (
        select(Account)
        .where(Account.user_id == user_id, func.lower(Account.name) == func.lower(wanted))
        .order_by(Account.name != wanted, Account.created_at)
        .limit(1)
    )
    return (await session.scalars(statement)).one_or_none()


async def category_names(
    session: AsyncSession, user_id: uuid.UUID, kind: CategoryKind | None = None, *, limit: int
) -> list[str]:
    statement = select(Category.name).where(Category.user_id == user_id)
    if kind is not None:
        statement = statement.where(Category.kind == kind)
    rows = await session.scalars(statement.order_by(func.lower(Category.name)).limit(limit))
    return list(rows)


async def account_names(session: AsyncSession, user_id: uuid.UUID, *, limit: int) -> list[str]:
    rows = await session.scalars(
        select(Account.name).where(Account.user_id == user_id).order_by(Account.name).limit(limit)
    )
    return list(rows)


async def names_of_categories(
    session: AsyncSession, user_id: uuid.UUID, ids: Collection[uuid.UUID]
) -> dict[uuid.UUID, str]:
    rows = await session.execute(
        select(Category.id, Category.name).where(Category.user_id == user_id, Category.id.in_(ids))
    )
    return {row.id: row.name for row in rows}


async def names_of_accounts(
    session: AsyncSession, user_id: uuid.UUID, ids: Collection[uuid.UUID]
) -> dict[uuid.UUID, str]:
    rows = await session.execute(
        select(Account.id, Account.name).where(Account.user_id == user_id, Account.id.in_(ids))
    )
    return {row.id: row.name for row in rows}
