"""Database access for budgets. Every query is scoped to one user.

Spending is aggregated in SQL: one query returns every budget together with what was spent in its
month and what the same category's budget of the month before carried over.
"""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date
from typing import Any

from sqlalchemy import (
    BigInteger,
    ColumnElement,
    Date,
    Select,
    and_,
    case,
    cast,
    func,
    select,
    update,
)
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import InstrumentedAttribute, aliased

from app.models import Budget, Category, EntryType, RepeatingBudget, Transaction

UNIQUE_MONTH_CONSTRAINT = "uq_budgets_user_id_category_id_month"

_previous = aliased(Budget, name="previous")
_covered = aliased(Category, name="covered")

type _DateExpression = ColumnElement[date] | InstrumentedAttribute[date]


class DuplicateBudgetError(Exception):
    """The category already has a budget for that month."""


@dataclass(frozen=True)
class BudgetWithUsage:
    budget: Budget
    spent_minor: int
    carried_over_minor: int
    repeats: bool


def _month_after(month: InstrumentedAttribute[date]) -> ColumnElement[date]:
    return cast(month + func.make_interval(0, 1), Date)


def _month_before(month: InstrumentedAttribute[date]) -> ColumnElement[date]:
    return cast(month - func.make_interval(0, 1), Date)


def _spent(
    *,
    user_id: InstrumentedAttribute[uuid.UUID],
    category_id: InstrumentedAttribute[uuid.UUID],
    currency: InstrumentedAttribute[str],
    start: _DateExpression,
    end: _DateExpression,
) -> ColumnElement[int]:
    """Expenses in the budget's currency, category and subcategories, dated in [start, end)."""
    # A join rather than a nested IN-subquery: the budget's columns must correlate with the
    # outer query at this level, or the subquery would range over every budget.
    total = (
        select(func.coalesce(func.sum(Transaction.amount_minor), 0))
        .join(_covered, _covered.id == Transaction.category_id)
        .where(
            Transaction.user_id == user_id,
            Transaction.type == EntryType.EXPENSE,
            Transaction.currency == currency,
            Transaction.occurred_on >= start,
            Transaction.occurred_on < end,
            (_covered.id == category_id) | (_covered.parent_id == category_id),
        )
        .scalar_subquery()
    )
    # SUM(bigint) is numeric in Postgres; amounts are bounded, so bigint is safe.
    return cast(total, BigInteger)


def _with_usage(user_id: uuid.UUID) -> Select[Budget, int, int, bool]:
    spent = _spent(
        user_id=Budget.user_id,
        category_id=Budget.category_id,
        currency=Budget.currency,
        start=Budget.month,
        end=_month_after(Budget.month),
    )
    previous_spent = _spent(
        user_id=_previous.user_id,
        category_id=_previous.category_id,
        currency=_previous.currency,
        start=_previous.month,
        end=Budget.month,
    )
    # Only the unspent part of last month's own amount carries over: overspending does not
    # shrink this month, and last month's carry-over is not passed on again.
    carried_over = case(
        (
            Budget.rollover.is_(True) & _previous.id.is_not(None),
            func.greatest(_previous.amount_minor - previous_spent, 0),
        ),
        else_=0,
    )
    return (
        select(
            Budget,
            spent.label("spent_minor"),
            cast(carried_over, BigInteger).label("carried_over_minor"),
            RepeatingBudget.id.is_not(None).label("repeats"),
        )
        .outerjoin(
            _previous,
            and_(
                _previous.user_id == Budget.user_id,
                _previous.category_id == Budget.category_id,
                _previous.month == _month_before(Budget.month),
                _previous.currency == Budget.currency,
            ),
        )
        .outerjoin(
            RepeatingBudget,
            and_(
                RepeatingBudget.user_id == Budget.user_id,
                RepeatingBudget.category_id == Budget.category_id,
                RepeatingBudget.currency == Budget.currency,
                RepeatingBudget.start_month <= Budget.month,
            ),
        )
        .where(Budget.user_id == user_id)
    )


async def list_budgets(
    session: AsyncSession, user_id: uuid.UUID, *, month: date, limit: int, offset: int
) -> tuple[list[BudgetWithUsage], int]:
    """One month's budgets, by category name."""
    conditions = [Budget.user_id == user_id, Budget.month == month]
    total = (
        await session.execute(select(func.count()).select_from(Budget).where(*conditions))
    ).scalar_one()
    rows = await session.execute(
        _with_usage(user_id)
        .join(Category, Category.id == Budget.category_id)
        .where(*conditions)
        .order_by(func.lower(Category.name), Budget.id)
        .limit(limit)
        .offset(offset)
    )
    return [BudgetWithUsage(*row) for row in rows], total


async def list_month_budgets(
    session: AsyncSession, user_id: uuid.UUID, month: date
) -> list[tuple[BudgetWithUsage, str]]:
    """All of one month's budgets, each with its category's name."""
    rows = await session.execute(
        _with_usage(user_id)
        .add_columns(Category.name)
        .join(Category, Category.id == Budget.category_id)
        .where(Budget.month == month)
    )
    return [(BudgetWithUsage(*usage), name) for *usage, name in rows]


async def get_budget_with_usage(
    session: AsyncSession, user_id: uuid.UUID, budget_id: uuid.UUID
) -> BudgetWithUsage | None:
    row = (await session.execute(_with_usage(user_id).where(Budget.id == budget_id))).one_or_none()
    return None if row is None else BudgetWithUsage(*row)


async def get_budget(
    session: AsyncSession, user_id: uuid.UUID, budget_id: uuid.UUID
) -> Budget | None:
    statement = select(Budget).where(Budget.id == budget_id, Budget.user_id == user_id)
    return (await session.execute(statement)).scalar_one_or_none()


async def save_budget(session: AsyncSession, budget: Budget) -> None:
    """Insert or flush changes, turning a second budget for the month into DuplicateBudgetError."""
    try:
        # A savepoint, so a duplicate doesn't abort the request's whole transaction.
        async with session.begin_nested():
            session.add(budget)
    except IntegrityError as exc:
        if UNIQUE_MONTH_CONSTRAINT in str(exc.orig):
            raise DuplicateBudgetError from exc
        raise


async def delete_budget(session: AsyncSession, budget: Budget) -> None:
    await session.delete(budget)
    await session.flush()


async def lock_repeating_budget(
    session: AsyncSession, user_id: uuid.UUID, category_id: uuid.UUID
) -> RepeatingBudget | None:
    statement = (
        select(RepeatingBudget)
        .where(RepeatingBudget.user_id == user_id, RepeatingBudget.category_id == category_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    return (await session.execute(statement)).scalar_one_or_none()


async def lock_due_repeating_budgets(
    session: AsyncSession, user_id: uuid.UUID, *, before: date
) -> Sequence[RepeatingBudget]:
    """Repeating budgets handled only for months earlier than `before`.

    The lock makes a second request wait; Postgres then rechecks the condition, so it finds
    nothing left to do."""
    statement = (
        select(RepeatingBudget)
        .where(RepeatingBudget.user_id == user_id, RepeatingBudget.created_through < before)
        .order_by(RepeatingBudget.id)  # One lock order, so two requests can't deadlock.
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    return (await session.scalars(statement)).all()


async def save_repeating_budget(
    session: AsyncSession, budget: Budget, *, created_through: date
) -> None:
    """Start repeating `budget`, replacing what its category repeated before."""
    values = {
        "amount_minor": budget.amount_minor,
        "currency": budget.currency,
        "rollover": budget.rollover,
        "start_month": budget.month,
    }
    statement = insert(RepeatingBudget).values(
        user_id=budget.user_id,
        category_id=budget.category_id,
        created_through=created_through,
        **values,
    )
    await session.execute(
        statement.on_conflict_do_update(
            index_elements=[RepeatingBudget.user_id, RepeatingBudget.category_id],
            set_={
                **values,
                # Never go back: a month handled once must not be created again.
                "created_through": func.greatest(RepeatingBudget.created_through, created_through),
                "updated_at": func.now(),
            },
        )
    )


async def delete_repeating_budget(session: AsyncSession, repeating: RepeatingBudget) -> None:
    await session.delete(repeating)
    await session.flush()


async def insert_missing_budgets(
    session: AsyncSession, repeating: RepeatingBudget, months: Sequence[date]
) -> None:
    """Add the repeating budget to each month that has no budget for its category yet."""
    rows = [
        {
            "user_id": repeating.user_id,
            "category_id": repeating.category_id,
            "month": month,
            "amount_minor": repeating.amount_minor,
            "currency": repeating.currency,
            "rollover": repeating.rollover,
        }
        for month in months
    ]
    await session.execute(
        insert(Budget)
        .values(rows)
        .on_conflict_do_nothing(index_elements=[Budget.user_id, Budget.category_id, Budget.month])
    )


async def update_later_budgets(
    session: AsyncSession, budget: Budget, changes: dict[str, Any]
) -> None:
    await session.execute(
        update(Budget)
        .where(
            Budget.user_id == budget.user_id,
            Budget.category_id == budget.category_id,
            Budget.currency == budget.currency,
            Budget.month > budget.month,
        )
        .values(**changes)
    )
