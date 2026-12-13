"""Keeps a shared expense equal to the transaction it was made from.

The transactions service calls these on every path that changes or deletes a transaction. They
take the same locks, in the same order, as `split_service` (transaction, then household).
"""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.domain import splitting
from app.models import SplitMode, Transaction, User
from app.modules.households import expense_repository as expenses
from app.modules.households import repository
from app.modules.households.errors import (
    SettlementMismatchError,
    SplitAmountMismatchError,
    SplitCurrencyMismatchError,
)


async def lock_transaction(session: AsyncSession, user: User, transaction_id: uuid.UUID) -> None:
    """Call before reading a transaction that is about to change. The row is read fresh under the
    lock, so neither a split being saved nor another edit at the same time works with old values."""
    await expenses.lock_transaction(session, user.id, transaction_id)


async def sync_split(session: AsyncSession, entry: Transaction) -> None:
    """After a transaction's fields were changed (not yet saved): bring its split along.

    The date follows. An equal split is recalculated for the same members when the amount
    changes; an exact one can't be, so the change is refused (409) and nothing is saved. A
    currency change is refused too, since the shares are in the old currency."""
    split = await expenses.get_for_transaction(session, entry.id)
    if split is None:
        return
    await repository.lock_household(session, split.household_id)
    # Read again under the lock: the split may have changed or been frozen while we waited.
    split = await expenses.get_for_transaction(session, entry.id)
    if split is None:
        return

    if entry.currency != split.currency:
        raise SplitCurrencyMismatchError
    if entry.amount_minor != split.amount_minor:
        if split.split_mode is not SplitMode.EQUAL:
            raise SplitAmountMismatchError
        shares = (await expenses.load_shares(session, [split.id])).get(split.id, [])
        recalculated = splitting.split_equally(
            entry.amount_minor, [share.member_id for share in shares]
        )
        await expenses.replace_shares(session, split.id, recalculated)
        split.amount_minor = entry.amount_minor
    split.occurred_on = entry.occurred_on
    await session.flush()


async def remove_split(session: AsyncSession, entry: Transaction) -> None:
    """Before a transaction is deleted: its split goes with it."""
    await expenses.lock_transaction_row(session, entry.id)
    split = await expenses.get_for_transaction(session, entry.id)
    if split is None:
        return
    await repository.lock_household(session, split.household_id)
    split = await expenses.get_for_transaction(session, entry.id)
    if split is not None:
        await expenses.delete_expense(session, split)


async def check_settlement(session: AsyncSession, entry: Transaction) -> None:
    """After a transaction's fields were changed: one made from a settlement keeps its amount and
    currency (409 otherwise), or the account and the household would tell two stories."""
    settlement = await expenses.get_settlement_of_transaction(session, entry.id)
    if settlement is not None and (
        (entry.amount_minor, entry.currency) != (settlement.amount_minor, settlement.currency)
    ):
        raise SettlementMismatchError
