"""Stored monthly summaries. Every query is scoped to one user."""

import uuid
from datetime import date, datetime

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import MonthlySummary


async def get_summary(
    session: AsyncSession, user_id: uuid.UUID, month: date, language: str
) -> MonthlySummary | None:
    statement = select(MonthlySummary).where(
        MonthlySummary.user_id == user_id,
        MonthlySummary.month == month,
        MonthlySummary.language == language,
    )
    return (await session.scalars(statement)).one_or_none()


async def save_summary(
    session: AsyncSession,
    user_id: uuid.UUID,
    month: date,
    language: str,
    text: str,
    *,
    written_at: datetime,
) -> MonthlySummary:
    """Stores the summary, replacing the one of the same month and language. One statement, so
    two requests at the same moment cannot collide on the unique key."""
    statement = (
        insert(MonthlySummary)
        .values(
            user_id=user_id,
            month=month,
            language=language,
            text=text,
            created_at=written_at,
            updated_at=written_at,
        )
        .on_conflict_do_update(
            index_elements=[MonthlySummary.user_id, MonthlySummary.month, MonthlySummary.language],
            set_={"text": text, "created_at": written_at, "updated_at": written_at},
        )
        .returning(MonthlySummary)
    )
    summary = await session.scalar(statement, execution_options={"populate_existing": True})
    assert summary is not None  # an upsert always returns its row
    return summary


async def delete_summaries(session: AsyncSession, user_id: uuid.UUID) -> None:
    """Forgets every summary of the user."""
    await session.execute(delete(MonthlySummary).where(MonthlySummary.user_id == user_id))
