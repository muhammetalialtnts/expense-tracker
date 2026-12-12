"""Database access for categories. Every query is scoped to one user."""

import uuid
from collections.abc import Collection

from sqlalchemy import exists, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.localization import Language
from app.models import Category, CategoryKind
from app.modules.categories.defaults import DEFAULT_CATEGORIES

NAME_UNIQUE_CONSTRAINT = "uq_categories_user_id_kind_parent_id_name"


class DuplicateCategoryNameError(Exception):
    pass


async def list_categories(
    session: AsyncSession,
    user_id: uuid.UUID,
    *,
    kind: CategoryKind | None,
    limit: int,
    offset: int,
) -> tuple[list[Category], int]:
    """One page of categories (expenses first, then by name) and the total count."""
    filters = [Category.user_id == user_id]
    if kind is not None:
        filters.append(Category.kind == kind)

    total = (
        await session.execute(select(func.count()).select_from(Category).where(*filters))
    ).scalar_one()
    rows = await session.scalars(
        select(Category)
        .where(*filters)
        .order_by(Category.kind, func.lower(Category.name), Category.id)
        .limit(limit)
        .offset(offset)
    )
    return list(rows), total


async def get_category(
    session: AsyncSession, user_id: uuid.UUID, category_id: uuid.UUID
) -> Category | None:
    return (
        await session.scalars(
            select(Category).where(Category.user_id == user_id, Category.id == category_id)
        )
    ).one_or_none()


async def find_top_level_by_name(
    session: AsyncSession, user_id: uuid.UUID, kind: CategoryKind, names: Collection[str]
) -> Category | None:
    """The oldest top-level category with one of the names, ignoring case."""
    statement = (
        select(Category)
        .where(
            Category.user_id == user_id,
            Category.kind == kind,
            Category.parent_id.is_(None),
            func.lower(Category.name).in_([func.lower(name) for name in names]),
        )
        .order_by(Category.created_at, Category.id)
        .limit(1)
    )
    return (await session.scalars(statement)).one_or_none()


async def has_subcategories(session: AsyncSession, category_id: uuid.UUID) -> bool:
    statement = select(exists().where(Category.parent_id == category_id))
    return bool((await session.execute(statement)).scalar_one())


async def save_category(session: AsyncSession, category: Category) -> None:
    """Insert or flush changes, turning a duplicate name into DuplicateCategoryNameError."""
    try:
        # A savepoint, so a duplicate name doesn't abort the request's whole transaction.
        async with session.begin_nested():
            session.add(category)
    except IntegrityError as exc:
        if NAME_UNIQUE_CONSTRAINT in str(exc.orig):
            raise DuplicateCategoryNameError from exc
        raise


async def delete_category(session: AsyncSession, category: Category) -> None:
    await session.delete(category)
    await session.flush()


async def create_default_categories(
    session: AsyncSession, user_id: uuid.UUID, language: Language
) -> None:
    session.add_all(
        Category(
            user_id=user_id,
            name=default.name.in_language(language),
            kind=default.kind,
            color=default.color,
            icon=default.icon,
        )
        for default in DEFAULT_CATEGORIES
    )
    await session.flush()
