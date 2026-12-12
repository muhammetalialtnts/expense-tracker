"""Savings goals for the signed-in user.

Money gets into a goal by hand, through entries: it is not linked to an account and never changes
an account balance or a transaction. The saved amount is the sum of the entries and may never go
below zero. Every change to a goal's entries locks the goal row first, so two simultaneous
requests cannot both slip past that rule.
"""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.domain.dates import parse_timezone, today_in
from app.models import SavingsGoal, SavingsGoalEntry, User
from app.modules.goals import repository
from app.modules.goals.errors import (
    GoalBalanceTooLowError,
    GoalCurrencyLockedError,
    GoalEntryNotFoundError,
    GoalNotFoundError,
)
from app.modules.goals.repository import GoalWithSaved
from app.modules.goals.schemas import EntryCreate, GoalCreate, GoalUpdate


async def _lock_or_404(session: AsyncSession, user: User, goal_id: uuid.UUID) -> SavingsGoal:
    goal = await repository.lock_goal(session, user.id, goal_id)
    if goal is None:
        raise GoalNotFoundError
    return goal


async def _reload(session: AsyncSession, user: User, goal: SavingsGoal) -> GoalWithSaved:
    # `updated_at` is set by the database, so reload the row rather than leave it expired.
    await session.refresh(goal)
    found = await repository.get_goal_with_saved(session, user.id, goal.id)
    assert found is not None  # the goal was just saved for this user
    return found


async def list_goals(
    session: AsyncSession, user: User, *, limit: int, offset: int
) -> tuple[list[GoalWithSaved], int]:
    return await repository.list_goals(session, user.id, limit=limit, offset=offset)


async def get_goal(session: AsyncSession, user: User, goal_id: uuid.UUID) -> GoalWithSaved:
    found = await repository.get_goal_with_saved(session, user.id, goal_id)
    if found is None:
        raise GoalNotFoundError
    return found


async def create_goal(session: AsyncSession, user: User, data: GoalCreate) -> GoalWithSaved:
    goal = SavingsGoal(
        **data.model_dump(exclude={"currency"}),
        user_id=user.id,
        currency=data.currency or user.default_currency,
    )
    await repository.add_goal(session, goal)
    return await _reload(session, user, goal)


async def update_goal(
    session: AsyncSession, user: User, goal_id: uuid.UUID, data: GoalUpdate
) -> GoalWithSaved:
    goal = await _lock_or_404(session, user, goal_id)
    changes = data.model_dump(exclude_unset=True)
    new_currency = changes.get("currency")
    if (
        new_currency is not None
        and new_currency != goal.currency
        and await repository.has_entries(session, goal.id)
    ):
        raise GoalCurrencyLockedError
    for field, value in changes.items():
        setattr(goal, field, value)
    await session.flush()
    return await _reload(session, user, goal)


async def delete_goal(session: AsyncSession, user: User, goal_id: uuid.UUID) -> None:
    """Delete the goal and its entries (the database cascades)."""
    await repository.delete_goal(session, await _lock_or_404(session, user, goal_id))


async def list_entries(
    session: AsyncSession, user: User, goal_id: uuid.UUID, *, limit: int, offset: int
) -> tuple[list[SavingsGoalEntry], int]:
    await get_goal(session, user, goal_id)
    return await repository.list_entries(session, goal_id, limit=limit, offset=offset)


async def add_entry(
    session: AsyncSession, user: User, clock: Clock, goal_id: uuid.UUID, data: EntryCreate
) -> SavingsGoalEntry:
    goal = await _lock_or_404(session, user, goal_id)
    if await repository.saved_minor(session, goal.id) + data.amount_minor < 0:
        raise GoalBalanceTooLowError
    entry = SavingsGoalEntry(
        goal_id=goal.id,
        amount_minor=data.amount_minor,
        entry_date=data.entry_date or today_in(parse_timezone(user.timezone), clock.now()),
        note=data.note,
    )
    await repository.add_entry(session, entry)
    return entry


async def delete_entry(
    session: AsyncSession, user: User, goal_id: uuid.UUID, entry_id: uuid.UUID
) -> None:
    """Remove one entry. Removing a deposit that was already taken out again is refused."""
    goal = await _lock_or_404(session, user, goal_id)
    entry = await repository.get_entry(session, goal.id, entry_id)
    if entry is None:
        raise GoalEntryNotFoundError
    if await repository.saved_minor(session, goal.id) - entry.amount_minor < 0:
        raise GoalBalanceTooLowError
    await repository.delete_entry(session, entry)
