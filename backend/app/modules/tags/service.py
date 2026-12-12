"""Tag CRUD for the signed-in user. Tags never change or remove transactions."""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.tags import tag_name_key
from app.models import Tag, User
from app.modules.tags import repository
from app.modules.tags.errors import TagNameTakenError, TagNotFoundError
from app.modules.tags.repository import DuplicateTagNameError
from app.modules.tags.schemas import TagCreate, TagUpdate


async def _get_or_404(session: AsyncSession, user: User, tag_id: uuid.UUID) -> Tag:
    tag = await repository.get_tag(session, user.id, tag_id)
    if tag is None:
        raise TagNotFoundError
    return tag


async def _save(session: AsyncSession, tag: Tag) -> None:
    try:
        await repository.save_tag(session, tag)
    except DuplicateTagNameError as exc:
        raise TagNameTakenError from exc


async def list_tags(
    session: AsyncSession, user: User, *, limit: int, offset: int
) -> tuple[list[Tag], int]:
    return await repository.list_tags(session, user.id, limit=limit, offset=offset)


async def create_tag(session: AsyncSession, user: User, data: TagCreate) -> Tag:
    tag = Tag(user_id=user.id, name=data.name, name_key=tag_name_key(data.name))
    await _save(session, tag)
    await session.refresh(tag)
    return tag


async def rename_tag(session: AsyncSession, user: User, tag_id: uuid.UUID, data: TagUpdate) -> Tag:
    tag = await _get_or_404(session, user, tag_id)
    tag.name = data.name
    tag.name_key = tag_name_key(data.name)
    await _save(session, tag)
    await session.refresh(tag)
    return tag


async def delete_tag(session: AsyncSession, user: User, tag_id: uuid.UUID) -> None:
    await repository.delete_tag(session, await _get_or_404(session, user, tag_id))
