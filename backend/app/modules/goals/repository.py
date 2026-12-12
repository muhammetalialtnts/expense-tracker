"""Database access for savings goals. Every query is scoped to one user.

The saved amount is never stored: it is the sum of the goal's entries, calculated in SQL.
"""

import uuid
from dataclasses import dataclass

from sqlalchemy import BigInteger, ColumnElement, Select, cast, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import SavingsGoal, SavingsGoalEntry


@dataclass(frozen=True)
class GoalWithSaved:
    goal: SavingsGoal
    saved_minor: int


def _saved_minor() -> ColumnElement[int]:
    # SUM(bigint) is numeric in Postgres; amounts are bounded, so bigint is safe.
    total = (
        select(func.coalesce(func.sum(SavingsGoalEntry.amount_minor), 0))
        .where(SavingsGoalEntry.goal_id == SavingsGoal.id)
        .scalar_subquery()
    )
    return cast(total, BigInteger)


def _with_saved(user_id: uuid.UUID) -> Select[SavingsGoal, int]:
    return select(SavingsGoal, _saved_minor().label("saved_minor")).where(
        SavingsGoal.user_id == user_id
    )


async def list_goals(
    session: AsyncSession, user_id: uuid.UUID, *, limit: int, offset: int
) -> tuple[list[GoalWithSaved], int]:
    """Goals with a date first (soonest first), then those without, oldest first."""
    total = (
        await session.execute(
            select(func.count()).select_from(SavingsGoal).where(SavingsGoal.user_id == user_id)
        )
    ).scalar_one()
    rows = await session.execute(
        _with_saved(user_id)
        .order_by(
            SavingsGoal.target_date.asc().nulls_last(), SavingsGoal.created_at, SavingsGoal.id
        )
        .limit(limit)
        .offset(offset)
    )
    return [GoalWithSaved(*row) for row in rows], total


async def get_goal_with_saved(
    session: AsyncSession, user_id: uuid.UUID, goal_id: uuid.UUID
) -> GoalWithSaved | None:
    statement = _with_saved(user_id).where(SavingsGoal.id == goal_id)
    row = (await session.execute(statement)).one_or_none()
    return None if row is None else GoalWithSaved(*row)


async def lock_goal(
    session: AsyncSession, user_id: uuid.UUID, goal_id: uuid.UUID
) -> SavingsGoal | None:
    """The goal, locked until the transaction ends.

    Changes to a goal's entries lock it first, so two requests cannot both pass the "not below
    zero" check against the same total: the second waits, then sees the first one's entry."""
    statement = (
        select(SavingsGoal)
        .where(SavingsGoal.id == goal_id, SavingsGoal.user_id == user_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    return (await session.execute(statement)).scalar_one_or_none()


async def add_goal(session: AsyncSession, goal: SavingsGoal) -> None:
    session.add(goal)
    await session.flush()


async def delete_goal(session: AsyncSession, goal: SavingsGoal) -> None:
    await session.delete(goal)
    await session.flush()


async def saved_minor(session: AsyncSession, goal_id: uuid.UUID) -> int:
    statement = select(func.coalesce(func.sum(SavingsGoalEntry.amount_minor), 0)).where(
        SavingsGoalEntry.goal_id == goal_id
    )
    return int((await session.execute(statement)).scalar_one())


async def has_entries(session: AsyncSession, goal_id: uuid.UUID) -> bool:
    statement = select(
        select(SavingsGoalEntry.id).where(SavingsGoalEntry.goal_id == goal_id).exists()
    )
    return bool((await session.execute(statement)).scalar_one())


async def list_entries(
    session: AsyncSession, goal_id: uuid.UUID, *, limit: int, offset: int
) -> tuple[list[SavingsGoalEntry], int]:
    """Newest first."""
    total = (
        await session.execute(
            select(func.count())
            .select_from(SavingsGoalEntry)
            .where(SavingsGoalEntry.goal_id == goal_id)
        )
    ).scalar_one()
    rows = await session.scalars(
        select(SavingsGoalEntry)
        .where(SavingsGoalEntry.goal_id == goal_id)
        .order_by(
            SavingsGoalEntry.entry_date.desc(),
            SavingsGoalEntry.created_at.desc(),
            SavingsGoalEntry.id,
        )
        .limit(limit)
        .offset(offset)
    )
    return list(rows), total


async def get_entry(
    session: AsyncSession, goal_id: uuid.UUID, entry_id: uuid.UUID
) -> SavingsGoalEntry | None:
    statement = select(SavingsGoalEntry).where(
        SavingsGoalEntry.id == entry_id, SavingsGoalEntry.goal_id == goal_id
    )
    return (await session.execute(statement)).scalar_one_or_none()


async def add_entry(session: AsyncSession, entry: SavingsGoalEntry) -> None:
    session.add(entry)
    await session.flush()
    await session.refresh(entry)


async def delete_entry(session: AsyncSession, entry: SavingsGoalEntry) -> None:
    await session.delete(entry)
    await session.flush()
