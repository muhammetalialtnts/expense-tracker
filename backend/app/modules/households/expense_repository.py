"""Database access for shared expenses, their shares and settlements. Always by `household_id`
(callers have already passed `access.require_member`), except the lookups by transaction, which
are for the transaction's owner."""

import uuid
from collections import defaultdict
from collections.abc import Collection, Mapping
from dataclasses import dataclass
from datetime import date

from sqlalchemy import delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    EntryType,
    HouseholdSettlement,
    SharedExpense,
    SharedExpenseShare,
    SplitMode,
    Transaction,
)

_REFRESH = {"populate_existing": True}


@dataclass(frozen=True)
class SharedExpenseView:
    expense: SharedExpense
    shares: list[SharedExpenseShare]


async def lock_transaction(
    session: AsyncSession, user_id: uuid.UUID, transaction_id: uuid.UUID
) -> Transaction | None:
    """The user's own transaction, read fresh under a row lock (so it can't change while it is
    being split). Other users' transactions are never returned."""
    statement = (
        select(Transaction)
        .where(Transaction.id == transaction_id, Transaction.user_id == user_id)
        .where(Transaction.type != EntryType.TRANSFER_IN)
        .with_for_update()
        .execution_options(**_REFRESH)
    )
    return (await session.execute(statement)).scalar_one_or_none()


async def lock_transaction_row(session: AsyncSession, transaction_id: uuid.UUID) -> None:
    """Lock a transaction's row without loading it, so an object already in the session keeps
    the changes made to it."""
    await session.execute(
        select(Transaction.id).where(Transaction.id == transaction_id).with_for_update()
    )


async def get_for_transaction(
    session: AsyncSession, transaction_id: uuid.UUID
) -> SharedExpense | None:
    statement = (
        select(SharedExpense)
        .where(SharedExpense.transaction_id == transaction_id)
        .execution_options(**_REFRESH)
    )
    return (await session.execute(statement)).scalar_one_or_none()


async def get_expense(
    session: AsyncSession, household_id: uuid.UUID, expense_id: uuid.UUID
) -> SharedExpense | None:
    statement = select(SharedExpense).where(
        SharedExpense.household_id == household_id, SharedExpense.id == expense_id
    )
    return (await session.execute(statement)).scalar_one_or_none()


async def list_expenses(
    session: AsyncSession, household_id: uuid.UUID, *, limit: int, offset: int
) -> tuple[list[SharedExpense], int]:
    where = SharedExpense.household_id == household_id
    total = (await session.execute(select(func.count()).where(where))).scalar_one()
    statement = (
        select(SharedExpense)
        .where(where)
        .order_by(
            SharedExpense.occurred_on.desc(), SharedExpense.created_at.desc(), SharedExpense.id
        )
        .limit(limit)
        .offset(offset)
    )
    return list((await session.scalars(statement)).all()), total


async def load_shares(
    session: AsyncSession, expense_ids: Collection[uuid.UUID]
) -> dict[uuid.UUID, list[SharedExpenseShare]]:
    """The shares of each expense, in a stable order (by member id)."""
    statement = (
        select(SharedExpenseShare)
        .where(SharedExpenseShare.shared_expense_id.in_(expense_ids))
        .order_by(SharedExpenseShare.member_id)
        .execution_options(**_REFRESH)
    )
    grouped: dict[uuid.UUID, list[SharedExpenseShare]] = defaultdict(list)
    for share in await session.scalars(statement):
        grouped[share.shared_expense_id].append(share)
    return grouped


async def to_views(session: AsyncSession, expenses: list[SharedExpense]) -> list[SharedExpenseView]:
    shares = await load_shares(session, [expense.id for expense in expenses])
    return [SharedExpenseView(expense, shares.get(expense.id, [])) for expense in expenses]


async def add_expense(
    session: AsyncSession,
    *,
    household_id: uuid.UUID,
    transaction_id: uuid.UUID,
    payer_member_id: uuid.UUID,
    split_mode: SplitMode,
    description: str,
    amount_minor: int,
    currency: str,
    occurred_on: date,
) -> SharedExpense:
    expense = SharedExpense(
        household_id=household_id,
        transaction_id=transaction_id,
        payer_member_id=payer_member_id,
        split_mode=split_mode,
        description=description,
        amount_minor=amount_minor,
        currency=currency,
        occurred_on=occurred_on,
    )
    session.add(expense)
    await session.flush()
    return expense


async def replace_shares(
    session: AsyncSession, expense_id: uuid.UUID, shares: Mapping[uuid.UUID, int]
) -> None:
    await session.execute(
        delete(SharedExpenseShare).where(SharedExpenseShare.shared_expense_id == expense_id)
    )
    session.add_all(
        SharedExpenseShare(shared_expense_id=expense_id, member_id=member_id, amount_minor=amount)
        for member_id, amount in shares.items()
    )
    await session.flush()


async def delete_expense(session: AsyncSession, expense: SharedExpense) -> None:
    await session.delete(expense)
    await session.flush()


async def add_settlement(
    session: AsyncSession,
    *,
    household_id: uuid.UUID,
    from_member_id: uuid.UUID,
    to_member_id: uuid.UUID,
    recorded_by_member_id: uuid.UUID,
    amount_minor: int,
    currency: str,
    occurred_on: date,
) -> HouseholdSettlement:
    settlement = HouseholdSettlement(
        household_id=household_id,
        from_member_id=from_member_id,
        to_member_id=to_member_id,
        recorded_by_member_id=recorded_by_member_id,
        amount_minor=amount_minor,
        currency=currency,
        occurred_on=occurred_on,
    )
    session.add(settlement)
    await session.flush()
    await session.refresh(settlement)
    return settlement


async def get_settlement(
    session: AsyncSession, household_id: uuid.UUID, settlement_id: uuid.UUID
) -> HouseholdSettlement | None:
    statement = select(HouseholdSettlement).where(
        HouseholdSettlement.household_id == household_id, HouseholdSettlement.id == settlement_id
    )
    # Read fresh: deleting a transaction clears the link in the database only.
    fresh = statement.execution_options(**_REFRESH)
    return (await session.execute(fresh)).scalar_one_or_none()


async def get_settlement_of_transaction(
    session: AsyncSession, transaction_id: uuid.UUID
) -> HouseholdSettlement | None:
    statement = select(HouseholdSettlement).where(
        or_(
            HouseholdSettlement.from_transaction_id == transaction_id,
            HouseholdSettlement.to_transaction_id == transaction_id,
        )
    )
    with session.no_autoflush:
        return (await session.scalars(statement)).one_or_none()


async def list_settlements(
    session: AsyncSession, household_id: uuid.UUID, *, limit: int, offset: int
) -> tuple[list[HouseholdSettlement], int]:
    where = HouseholdSettlement.household_id == household_id
    total = (await session.execute(select(func.count()).where(where))).scalar_one()
    statement = (
        select(HouseholdSettlement)
        .where(where)
        .order_by(
            HouseholdSettlement.occurred_on.desc(),
            HouseholdSettlement.created_at.desc(),
            HouseholdSettlement.id,
        )
        .limit(limit)
        .offset(offset)
    )
    return list((await session.scalars(statement)).all()), total


async def delete_settlement(session: AsyncSession, settlement: HouseholdSettlement) -> None:
    await session.delete(settlement)
    await session.flush()
