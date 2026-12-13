"""Lookups by name for the tools: the model names categories and accounts, it never knows ids.
Every query is scoped to one user."""

import uuid
from collections.abc import Collection
from dataclasses import dataclass
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.stats import Period
from app.models import Account, Category, CategoryKind, EntryType, RecurringPayment, Transaction


async def find_category(
    session: AsyncSession, user_id: uuid.UUID, name: str, kind: CategoryKind
) -> Category | None:
    """The user's category of that kind with the name (ignoring case); top-level ones first."""
    statement = (
        select(Category)
        .where(
            Category.user_id == user_id,
            Category.kind == kind,
            func.lower(Category.name) == func.lower(name.strip()),
        )
        .order_by(Category.parent_id.is_not(None), Category.created_at)
        .limit(1)
    )
    return (await session.scalars(statement)).one_or_none()


async def find_account(session: AsyncSession, user_id: uuid.UUID, name: str) -> Account | None:
    """The user's account with the name (ignoring case). "Card" and "card" can both exist: the
    exact spelling comes first."""
    wanted = name.strip()
    statement = (
        select(Account)
        .where(Account.user_id == user_id, func.lower(Account.name) == func.lower(wanted))
        .order_by(Account.name != wanted, Account.created_at)
        .limit(1)
    )
    return (await session.scalars(statement)).one_or_none()


async def category_names(
    session: AsyncSession, user_id: uuid.UUID, kind: CategoryKind | None = None, *, limit: int
) -> list[str]:
    statement = select(Category.name).where(Category.user_id == user_id)
    if kind is not None:
        statement = statement.where(Category.kind == kind)
    rows = await session.scalars(statement.order_by(func.lower(Category.name)).limit(limit))
    return list(rows)


async def account_names(session: AsyncSession, user_id: uuid.UUID, *, limit: int) -> list[str]:
    rows = await session.scalars(
        select(Account.name).where(Account.user_id == user_id).order_by(Account.name).limit(limit)
    )
    return list(rows)


async def names_of_categories(
    session: AsyncSession, user_id: uuid.UUID, ids: Collection[uuid.UUID]
) -> dict[uuid.UUID, str]:
    rows = await session.execute(
        select(Category.id, Category.name).where(Category.user_id == user_id, Category.id.in_(ids))
    )
    return {row.id: row.name for row in rows}


async def names_of_accounts(
    session: AsyncSession, user_id: uuid.UUID, ids: Collection[uuid.UUID]
) -> dict[uuid.UUID, str]:
    rows = await session.execute(
        select(Account.id, Account.name).where(Account.user_id == user_id, Account.id.in_(ids))
    )
    return {row.id: row.name for row in rows}


@dataclass(frozen=True)
class LargeExpense:
    day: date
    amount_minor: int
    currency: str
    payee: str | None
    category: str | None


async def largest_expenses(
    session: AsyncSession, user_id: uuid.UUID, period: Period, *, currency: str, limit: int
) -> list[LargeExpense]:
    """The biggest expenses of a period in one currency (transfers are not expenses)."""
    statement = (
        select(
            Transaction.occurred_on,
            Transaction.amount_minor,
            Transaction.currency,
            Transaction.payee,
            Category.name,
        )
        .outerjoin(Category, Category.id == Transaction.category_id)
        .where(
            Transaction.user_id == user_id,
            Transaction.type == EntryType.EXPENSE,
            Transaction.currency == currency,
            Transaction.occurred_on.between(period.start, period.end),
        )
        .order_by(Transaction.amount_minor.desc(), Transaction.occurred_on, Transaction.id)
        .limit(limit)
    )
    return [LargeExpense(*row) for row in await session.execute(statement)]


async def subscriptions_started(
    session: AsyncSession, user_id: uuid.UUID, period: Period
) -> list[RecurringPayment]:
    """Subscriptions whose first payment date is in the period, newest first."""
    statement = (
        select(RecurringPayment)
        .where(
            RecurringPayment.user_id == user_id,
            RecurringPayment.is_subscription.is_(True),
            RecurringPayment.start_date.between(period.start, period.end),
        )
        .order_by(RecurringPayment.start_date.desc(), RecurringPayment.id)
    )
    return list(await session.scalars(statement))
