"""Database access for tags. Every query is scoped to one user."""

import uuid
from collections.abc import Collection

from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Tag, TransactionTag

NAME_UNIQUE_CONSTRAINT = "uq_tags_user_id_name_key"


class DuplicateTagNameError(Exception):
    pass


async def list_tags(
    session: AsyncSession, user_id: uuid.UUID, *, limit: int, offset: int
) -> tuple[list[Tag], int]:
    total = (
        await session.execute(select(func.count()).select_from(Tag).where(Tag.user_id == user_id))
    ).scalar_one()
    rows = await session.scalars(
        select(Tag)
        .where(Tag.user_id == user_id)
        .order_by(Tag.name_key, Tag.id)
        .limit(limit)
        .offset(offset)
    )
    return list(rows), total


async def get_tag(session: AsyncSession, user_id: uuid.UUID, tag_id: uuid.UUID) -> Tag | None:
    return (
        await session.scalars(select(Tag).where(Tag.user_id == user_id, Tag.id == tag_id))
    ).one_or_none()


async def count_owned(
    session: AsyncSession, user_id: uuid.UUID, tag_ids: Collection[uuid.UUID]
) -> int:
    """How many of the ids are the user's own tags."""
    statement = (
        select(func.count()).select_from(Tag).where(Tag.user_id == user_id, Tag.id.in_(tag_ids))
    )
    return (await session.execute(statement)).scalar_one()


async def save_tag(session: AsyncSession, tag: Tag) -> None:
    """Insert or flush changes, turning a duplicate name into DuplicateTagNameError."""
    try:
        # A savepoint, so a duplicate name doesn't abort the request's whole transaction.
        async with session.begin_nested():
            session.add(tag)
    except IntegrityError as exc:
        if NAME_UNIQUE_CONSTRAINT in str(exc.orig):
            raise DuplicateTagNameError from exc
        raise


async def delete_tag(session: AsyncSession, tag: Tag) -> None:
    """Delete the tag; the database removes its links, never the transactions."""
    await session.delete(tag)
    await session.flush()


async def replace_transaction_tags(
    session: AsyncSession, transaction_id: uuid.UUID, tag_ids: Collection[uuid.UUID]
) -> None:
    """Make the transaction's tags exactly `tag_ids`."""
    current = set(
        await session.scalars(
            select(TransactionTag.tag_id).where(TransactionTag.transaction_id == transaction_id)
        )
    )
    wanted = set(tag_ids)
    removed = current - wanted
    if removed:
        await session.execute(
            delete(TransactionTag).where(
                TransactionTag.transaction_id == transaction_id, TransactionTag.tag_id.in_(removed)
            )
        )
    session.add_all(
        TransactionTag(transaction_id=transaction_id, tag_id=tag_id) for tag_id in wanted - current
    )
    await session.flush()
