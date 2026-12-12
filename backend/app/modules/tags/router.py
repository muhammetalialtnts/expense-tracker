import uuid
from http import HTTPStatus

from fastapi import APIRouter

from app.core.db import DbSession
from app.core.openapi import CONFLICT, NOT_FOUND, UNAUTHORIZED, UNPROCESSABLE
from app.core.pagination import Page, PageMeta, PageParamsDep
from app.modules.auth.dependencies import CurrentUser
from app.modules.tags import service
from app.modules.tags.schemas import TagCreate, TagRead, TagUpdate

router = APIRouter(prefix="/tags", tags=["tags"])


@router.get("", response_model=Page[TagRead], responses=UNAUTHORIZED)
async def list_tags(user: CurrentUser, session: DbSession, page: PageParamsDep) -> Page[TagRead]:
    """Sorted by name, ignoring case."""
    tags, total = await service.list_tags(session, user, limit=page.page_size, offset=page.offset)
    return Page(
        data=[TagRead.model_validate(tag) for tag in tags],
        meta=PageMeta(page=page.page, page_size=page.page_size, total=total),
    )


@router.post(
    "",
    response_model=TagRead,
    status_code=HTTPStatus.CREATED,
    responses={**UNAUTHORIZED, **CONFLICT, **UNPROCESSABLE},
)
async def create_tag(data: TagCreate, user: CurrentUser, session: DbSession) -> TagRead:
    """Names are unique per user, ignoring case (and the Turkish dotted and dotless i)."""
    return TagRead.model_validate(await service.create_tag(session, user, data))


@router.patch(
    "/{tag_id}",
    response_model=TagRead,
    responses={**UNAUTHORIZED, **NOT_FOUND, **CONFLICT, **UNPROCESSABLE},
)
async def rename_tag(
    tag_id: uuid.UUID, data: TagUpdate, user: CurrentUser, session: DbSession
) -> TagRead:
    return TagRead.model_validate(await service.rename_tag(session, user, tag_id, data))


@router.delete(
    "/{tag_id}",
    status_code=HTTPStatus.NO_CONTENT,
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def delete_tag(tag_id: uuid.UUID, user: CurrentUser, session: DbSession) -> None:
    """Removes the tag from its transactions; the transactions themselves are kept."""
    await service.delete_tag(session, user, tag_id)
