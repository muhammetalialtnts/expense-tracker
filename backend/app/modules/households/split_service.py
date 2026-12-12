"""Splitting a transaction with a household, and reading the household's shared expenses.

Only the owner of an expense transaction can split it, and the owner is the payer. The shared
expense keeps its own copy of the amount, currency and date; `transaction_sync` keeps that copy
equal to the transaction while the payer is an active member.
"""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.domain import splitting
from app.models import EntryType, SharedExpense, SplitMode, Transaction, User
from app.modules.households import expense_repository as expenses
from app.modules.households import repository
from app.modules.households.access import require_member
from app.modules.households.errors import (
    InvalidSplitError,
    SharedExpenseNotFoundError,
    SplitInOtherHouseholdError,
    SplitNotFoundError,
)
from app.modules.households.expense_repository import SharedExpenseView
from app.modules.households.expense_schemas import SplitWrite
from app.modules.transactions.errors import TransactionNotFoundError


async def _owned_expense_transaction(
    session: AsyncSession, user: User, transaction_id: uuid.UUID
) -> Transaction:
    entry = await expenses.lock_transaction(session, user.id, transaction_id)
    if entry is None:
        raise TransactionNotFoundError
    return entry


async def _checked_shares(
    session: AsyncSession, entry: Transaction, expense: SharedExpense | None, data: SplitWrite
) -> dict[uuid.UUID, int]:
    """The shares to save: calculated for an equal split, validated for an exact one.

    Someone who has left can't be added, but can stay in an `expense` they were already part of."""
    if data.split_mode is SplitMode.EQUAL:
        assert data.member_ids is not None  # guaranteed by SplitWrite
        member_ids = data.member_ids
    else:
        assert data.shares is not None  # guaranteed by SplitWrite
        member_ids = [share.member_id for share in data.shares]

    active = await repository.get_active_members(session, data.household_id, member_ids)
    allowed = {member.id for member in active}
    if expense is not None:
        current = await expenses.load_shares(session, [expense.id])
        allowed |= {share.member_id for share in current.get(expense.id, [])}
    if not allowed.issuperset(member_ids):
        raise InvalidSplitError("Everyone in the split must be an active member of the household")
    try:
        if data.split_mode is SplitMode.EQUAL:
            return splitting.split_equally(entry.amount_minor, member_ids)
        assert data.shares is not None
        exact = {share.member_id: share.amount_minor for share in data.shares}
        splitting.check_exact_split(entry.amount_minor, exact)
    except splitting.InvalidSplitError as exc:
        raise InvalidSplitError(str(exc)) from exc
    return exact


async def save_split(
    session: AsyncSession, user: User, transaction_id: uuid.UUID, data: SplitWrite
) -> SharedExpenseView:
    """Split the user's expense with a household, or replace its existing split."""
    # Lock order everywhere: the transaction, then the household.
    entry = await _owned_expense_transaction(session, user, transaction_id)
    if entry.type is not EntryType.EXPENSE:
        raise InvalidSplitError("Only expenses can be split")
    payer = await require_member(session, user, data.household_id, lock=True)

    expense = await expenses.get_for_transaction(session, entry.id)
    if expense is not None and expense.household_id != data.household_id:
        raise SplitInOtherHouseholdError
    shares = await _checked_shares(session, entry, expense, data)
    if expense is None:
        expense = await expenses.add_expense(
            session,
            household_id=data.household_id,
            transaction_id=entry.id,
            payer_member_id=payer.id,
            split_mode=data.split_mode,
            description=data.description,
            amount_minor=entry.amount_minor,
            currency=entry.currency,
            occurred_on=entry.occurred_on,
        )
    else:
        expense.split_mode = data.split_mode
        expense.description = data.description
        expense.amount_minor = entry.amount_minor
        expense.currency = entry.currency
        expense.occurred_on = entry.occurred_on
    await expenses.replace_shares(session, expense.id, shares)
    await session.refresh(expense)
    return (await expenses.to_views(session, [expense]))[0]


async def get_split(
    session: AsyncSession, user: User, transaction_id: uuid.UUID
) -> SharedExpenseView:
    entry = await _owned_expense_transaction(session, user, transaction_id)
    expense = await expenses.get_for_transaction(session, entry.id)
    if expense is None:
        raise SplitNotFoundError
    return (await expenses.to_views(session, [expense]))[0]


async def remove_split(session: AsyncSession, user: User, transaction_id: uuid.UUID) -> None:
    entry = await _owned_expense_transaction(session, user, transaction_id)
    expense = await expenses.get_for_transaction(session, entry.id)
    if expense is None:
        raise SplitNotFoundError
    await require_member(session, user, expense.household_id, lock=True)
    expense = await expenses.get_for_transaction(session, entry.id)
    if expense is None:
        raise SplitNotFoundError
    await expenses.delete_expense(session, expense)


async def list_shared_expenses(
    session: AsyncSession, user: User, household_id: uuid.UUID, *, limit: int, offset: int
) -> tuple[list[SharedExpenseView], int]:
    await require_member(session, user, household_id)
    found, total = await expenses.list_expenses(session, household_id, limit=limit, offset=offset)
    return await expenses.to_views(session, found), total


async def get_shared_expense(
    session: AsyncSession, user: User, household_id: uuid.UUID, expense_id: uuid.UUID
) -> SharedExpenseView:
    await require_member(session, user, household_id)
    expense: SharedExpense | None = await expenses.get_expense(session, household_id, expense_id)
    if expense is None:
        raise SharedExpenseNotFoundError
    return (await expenses.to_views(session, [expense]))[0]
