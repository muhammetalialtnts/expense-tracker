"""Category CRUD for the signed-in user. Categories nest one level deep, within one kind."""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Category, CategoryKind, User
from app.modules.categories import repository
from app.modules.categories.errors import (
    CategoryHasSubcategoriesError,
    CategoryNameTakenError,
    CategoryNotFoundError,
    InvalidParentCategoryError,
)
from app.modules.categories.repository import DuplicateCategoryNameError
from app.modules.categories.schemas import CategoryCreate, CategoryUpdate


async def _get_or_404(session: AsyncSession, user: User, category_id: uuid.UUID) -> Category:
    category = await repository.get_category(session, user.id, category_id)
    if category is None:
        raise CategoryNotFoundError
    return category


async def _save(session: AsyncSession, category: Category) -> None:
    try:
        await repository.save_category(session, category)
    except DuplicateCategoryNameError as exc:
        raise CategoryNameTakenError from exc


async def _check_parent(
    session: AsyncSession,
    user: User,
    parent_id: uuid.UUID,
    *,
    kind: CategoryKind,
    child_id: uuid.UUID | None = None,
) -> None:
    """A parent must be the user's own top-level category of the same kind."""
    if parent_id == child_id:
        raise InvalidParentCategoryError("A category cannot be its own parent")
    parent = await repository.get_category(session, user.id, parent_id)
    if parent is None:
        raise InvalidParentCategoryError("The parent category does not exist")
    if parent.parent_id is not None:
        raise InvalidParentCategoryError("Categories can only be nested one level deep")
    if parent.kind != kind:
        raise InvalidParentCategoryError("The parent category must be of the same kind")
    if child_id is not None and await repository.has_subcategories(session, child_id):
        raise InvalidParentCategoryError("A category with subcategories cannot be nested")


async def list_categories(
    session: AsyncSession, user: User, *, kind: CategoryKind | None, limit: int, offset: int
) -> tuple[list[Category], int]:
    return await repository.list_categories(session, user.id, kind=kind, limit=limit, offset=offset)


async def get_category(session: AsyncSession, user: User, category_id: uuid.UUID) -> Category:
    return await _get_or_404(session, user, category_id)


async def create_category(session: AsyncSession, user: User, data: CategoryCreate) -> Category:
    if data.parent_id is not None:
        await _check_parent(session, user, data.parent_id, kind=data.kind)
    category = Category(user_id=user.id, **data.model_dump())
    await _save(session, category)
    await session.refresh(category)
    return category


async def update_category(
    session: AsyncSession, user: User, category_id: uuid.UUID, data: CategoryUpdate
) -> Category:
    """Apply only the fields the client sent."""
    category = await _get_or_404(session, user, category_id)
    changes = data.model_dump(exclude_unset=True)
    new_parent_id = changes.get("parent_id")
    if new_parent_id is not None and new_parent_id != category.parent_id:
        await _check_parent(session, user, new_parent_id, kind=category.kind, child_id=category.id)
    for field, value in changes.items():
        setattr(category, field, value)
    await _save(session, category)
    # `updated_at` is set by the database, so reload the row rather than leave it expired.
    await session.refresh(category)
    return category


async def delete_category(session: AsyncSession, user: User, category_id: uuid.UUID) -> None:
    category = await _get_or_404(session, user, category_id)
    if await repository.has_subcategories(session, category.id):
        raise CategoryHasSubcategoriesError
    await repository.delete_category(session, category)
