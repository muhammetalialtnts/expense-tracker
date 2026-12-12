"""Monthly budgets per expense category for the signed-in user.

A budget covers its category and that category's subcategories, and counts only expenses in the
budget's own currency (there is no currency conversion). With `rollover`, the unspent part of the
previous month's budget for the same category (in the same currency) is added to this month's.
Budgets that repeat every month are in `repeating.py`.
"""

import uuid
from datetime import date

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.domain.dates import month_start, parse_timezone, today_in
from app.models import Budget, CategoryKind, User
from app.modules.budgets import repeating, repository
from app.modules.budgets.errors import (
    BudgetAlreadyExistsError,
    BudgetNotFoundError,
    InvalidBudgetError,
)
from app.modules.budgets.repository import BudgetWithUsage, DuplicateBudgetError
from app.modules.budgets.schemas import BudgetCreate, BudgetUpdate
from app.modules.categories import repository as categories


def current_month(user: User, clock: Clock) -> date:
    """The first day of this month in the user's timezone."""
    return month_start(today_in(parse_timezone(user.timezone), clock.now()))


async def _check_category(session: AsyncSession, user: User, category_id: uuid.UUID) -> None:
    category = await categories.get_category(session, user.id, category_id)
    if category is None:
        raise InvalidBudgetError("The category does not exist")
    if category.kind is not CategoryKind.EXPENSE:
        raise InvalidBudgetError("Budgets are for expense categories only")


async def _save(session: AsyncSession, budget: Budget) -> None:
    try:
        await repository.save_budget(session, budget)
    except DuplicateBudgetError as exc:
        raise BudgetAlreadyExistsError from exc


async def _get_or_404(session: AsyncSession, user: User, budget_id: uuid.UUID) -> Budget:
    budget = await repository.get_budget(session, user.id, budget_id)
    if budget is None:
        raise BudgetNotFoundError
    return budget


async def _with_usage(session: AsyncSession, user: User, budget: Budget) -> BudgetWithUsage:
    # `updated_at` is set by the database, so reload the row rather than leave it expired.
    await session.refresh(budget)
    found = await repository.get_budget_with_usage(session, user.id, budget.id)
    assert found is not None  # the budget was just saved for this user
    return found


async def list_budgets(
    session: AsyncSession, user: User, clock: Clock, *, month: date | None, limit: int, offset: int
) -> tuple[list[BudgetWithUsage], int]:
    """One month's budgets. Also creates this month's repeating budgets if it has just begun."""
    this_month = current_month(user, clock)
    await repeating.create_due_budgets(session, user, current_month=this_month)
    return await repository.list_budgets(
        session,
        user.id,
        month=month or this_month,
        limit=limit,
        offset=offset,
    )


async def list_current_budgets(
    session: AsyncSession, user: User, clock: Clock
) -> list[tuple[BudgetWithUsage, str]]:
    """All of this month's budgets with their category names, repeating ones included."""
    this_month = current_month(user, clock)
    await repeating.create_due_budgets(session, user, current_month=this_month)
    return await repository.list_month_budgets(session, user.id, this_month)


async def get_budget(session: AsyncSession, user: User, budget_id: uuid.UUID) -> BudgetWithUsage:
    found = await repository.get_budget_with_usage(session, user.id, budget_id)
    if found is None:
        raise BudgetNotFoundError
    return found


async def create_budget(
    session: AsyncSession, user: User, clock: Clock, data: BudgetCreate
) -> BudgetWithUsage:
    await _check_category(session, user, data.category_id)
    budget = Budget(
        **data.model_dump(exclude={"currency", "repeats"}),
        user_id=user.id,
        currency=data.currency or user.default_currency,
    )
    await _save(session, budget)
    if data.repeats:
        await repeating.start_repeating(session, budget, current_month=current_month(user, clock))
    return await _with_usage(session, user, budget)


async def update_budget(
    session: AsyncSession, user: User, clock: Clock, budget_id: uuid.UUID, data: BudgetUpdate
) -> BudgetWithUsage:
    budget = await _get_or_404(session, user, budget_id)
    changes = data.model_dump(exclude_unset=True, exclude={"repeats"})
    for field, value in changes.items():
        setattr(budget, field, value)
    await _save(session, budget)

    found = await repeating.find_repeating(session, budget)
    if found is None:
        if data.repeats:
            this_month = current_month(user, clock)
            await repeating.start_repeating(session, budget, current_month=this_month)
    elif data.repeats is False:
        await repeating.stop_repeating(session, found)
    elif changes:
        await repeating.apply_to_later_months(session, found, budget, changes)
    return await _with_usage(session, user, budget)


async def delete_budget(session: AsyncSession, user: User, budget_id: uuid.UUID) -> None:
    """Delete one month's budget. If it repeats, no new months follow; the other months stay."""
    budget = await _get_or_404(session, user, budget_id)
    found = await repeating.find_repeating(session, budget)
    if found is not None:
        await repeating.stop_repeating(session, found)
    await repository.delete_budget(session, budget)
