import uuid
from http import HTTPStatus
from typing import Annotated

from fastapi import APIRouter, Query

from app.core.db import DbSession
from app.core.openapi import CONFLICT, NOT_FOUND, UNAUTHORIZED, UNPROCESSABLE
from app.core.pagination import Page, PageMeta, PageParamsDep
from app.models import CategoryKind
from app.modules.auth.dependencies import CurrentUser
from app.modules.categories import service
from app.modules.categories.schemas import CategoryCreate, CategoryRead, CategoryUpdate

router = APIRouter(prefix="/categories", tags=["categories"])


@router.get("", response_model=Page[CategoryRead], responses=UNAUTHORIZED)
async def list_categories(
    user: CurrentUser,
    session: DbSession,
    page: PageParamsDep,
    kind: Annotated[CategoryKind | None, Query()] = None,
) -> Page[CategoryRead]:
    """Expense categories first, then income, each sorted by name. Use `parent_id` to group."""
    categories, total = await service.list_categories(
        session, user, kind=kind, limit=page.page_size, offset=page.offset
    )
    return Page(
        data=[CategoryRead.model_validate(category) for category in categories],
        meta=PageMeta(page=page.page, page_size=page.page_size, total=total),
    )


@router.post(
    "",
    response_model=CategoryRead,
    status_code=HTTPStatus.CREATED,
    responses={**UNAUTHORIZED, **CONFLICT, **UNPROCESSABLE},
)
async def create_category(
    data: CategoryCreate, user: CurrentUser, session: DbSession
) -> CategoryRead:
    return CategoryRead.model_validate(await service.create_category(session, user, data))


@router.get("/{category_id}", response_model=CategoryRead, responses={**UNAUTHORIZED, **NOT_FOUND})
async def get_category(
    category_id: uuid.UUID, user: CurrentUser, session: DbSession
) -> CategoryRead:
    return CategoryRead.model_validate(await service.get_category(session, user, category_id))


@router.patch(
    "/{category_id}",
    response_model=CategoryRead,
    responses={**UNAUTHORIZED, **NOT_FOUND, **CONFLICT, **UNPROCESSABLE},
)
async def update_category(
    category_id: uuid.UUID, data: CategoryUpdate, user: CurrentUser, session: DbSession
) -> CategoryRead:
    updated = await service.update_category(session, user, category_id, data)
    return CategoryRead.model_validate(updated)


@router.delete(
    "/{category_id}",
    status_code=HTTPStatus.NO_CONTENT,
    responses={**UNAUTHORIZED, **NOT_FOUND, **CONFLICT, **UNPROCESSABLE},
)
async def delete_category(
    category_id: uuid.UUID,
    user: CurrentUser,
    session: DbSession,
    replacement_id: Annotated[
        uuid.UUID | None,
        Query(description="Required if the category has transactions; they move to it."),
    ] = None,
) -> None:
    """Fails with 409 while the category has subcategories, or has transactions and no
    `replacement_id` (a category of the same kind) to move them to."""
    await service.delete_category(session, user, category_id, replacement_id=replacement_id)
