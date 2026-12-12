"""Budgets that repeat every month.

A `RepeatingBudget` holds the limit a category gets in each new month. The months themselves are
ordinary budgets, created the first time budgets are listed in a new month (`create_due_budgets`),
including any month in which the app was not opened. A budget belongs to the repetition if it is in
the same category and currency and not before the month the repetition started.
"""

from datetime import date, timedelta
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.dates import month_start, next_month_start
from app.models import Budget, RepeatingBudget, User
from app.modules.budgets import repository


def _covers(repeating: RepeatingBudget, budget: Budget) -> bool:
    return repeating.start_month <= budget.month and repeating.currency == budget.currency


async def find_repeating(session: AsyncSession, budget: Budget) -> RepeatingBudget | None:
    """The repetition `budget` belongs to, locked so a new month can't be created meanwhile."""
    repeating = await repository.lock_repeating_budget(session, budget.user_id, budget.category_id)
    return repeating if repeating is not None and _covers(repeating, budget) else None


async def start_repeating(session: AsyncSession, budget: Budget, *, current_month: date) -> None:
    """Repeat `budget` from now on. Months that are already over are not filled in."""
    last_month = month_start(current_month - timedelta(days=1))
    await repository.save_repeating_budget(
        session, budget, created_through=max(budget.month, last_month)
    )


async def stop_repeating(session: AsyncSession, repeating: RepeatingBudget) -> None:
    """Create no more months. The budgets that exist stay."""
    await repository.delete_repeating_budget(session, repeating)


async def apply_to_later_months(
    session: AsyncSession, repeating: RepeatingBudget, budget: Budget, changes: dict[str, Any]
) -> None:
    """Give the months after `budget`, existing and new, the values just changed on it."""
    for field, value in changes.items():
        setattr(repeating, field, value)
    await repository.update_later_budgets(session, budget, changes)


async def create_due_budgets(session: AsyncSession, user: User, *, current_month: date) -> None:
    """Create every repeating budget's missing months, up to and including `current_month`.

    A month that already has a budget for the category keeps it."""
    for repeating in await repository.lock_due_repeating_budgets(
        session, user.id, before=current_month
    ):
        months = []
        month = next_month_start(repeating.created_through)
        while month <= current_month:
            months.append(month)
            month = next_month_start(month)
        await repository.insert_missing_budgets(session, repeating, months)
        repeating.created_through = current_month
    await session.flush()
