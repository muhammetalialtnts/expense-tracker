import uuid
from datetime import date

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AiUsage


async def used_on(session: AsyncSession, user_id: uuid.UUID, day: date) -> int:
    statement = select(AiUsage.requests).where(AiUsage.user_id == user_id, AiUsage.day == day)
    return await session.scalar(statement) or 0


async def count_use(session: AsyncSession, user_id: uuid.UUID, day: date, *, limit: int) -> bool:
    """Count one use unless `limit` is reached; says whether it was counted. One statement, so
    requests at the same moment can't get past the limit together."""
    statement = (
        insert(AiUsage)
        .values(user_id=user_id, day=day, requests=1)
        .on_conflict_do_update(
            index_elements=[AiUsage.user_id, AiUsage.day],
            set_={"requests": AiUsage.requests + 1},
            where=AiUsage.requests < limit,
        )
        .returning(AiUsage.requests)
    )
    return await session.scalar(statement) is not None
