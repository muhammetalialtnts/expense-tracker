"""Settlements (money handed over outside the app) and the balances they bring to zero.

Either of the two people involved can record it, and names the account of theirs the money left or
arrived in. The other person adds it to their own account when they like (`settlement_accounts.py`).
Whoever recorded it can delete it.
"""

import uuid
from dataclasses import dataclass

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.domain.dates import parse_timezone, today_in
from app.models import HouseholdSettlement, User
from app.modules.households import balances, repository, settlement_accounts
from app.modules.households import expense_repository as expenses
from app.modules.households.access import require_member
from app.modules.households.balances import CurrencyPayment, MemberBalance
from app.modules.households.errors import (
    InvalidSettlementError,
    NotYourSettlementError,
    SettlementLockedError,
    SettlementNotFoundError,
)
from app.modules.households.expense_schemas import SettlementAccount, SettlementCreate
from app.modules.receipts.storage import ReceiptStore


@dataclass(frozen=True)
class SettlementView:
    """A settlement as one member sees it: the other person's account stays private."""

    settlement: HouseholdSettlement
    is_in_my_account: bool
    can_add_to_account: bool


def _view(settlement: HouseholdSettlement, member_id: uuid.UUID) -> SettlementView:
    is_mine = member_id in (settlement.from_member_id, settlement.to_member_id)
    is_added = settlement_accounts.transaction_id_of(settlement, member_id) is not None
    return SettlementView(settlement, is_added, is_mine and not is_added)


def _moves_toward_zero(balance_before: int, change: int) -> bool:
    """True when `change` brings a balance closer to zero without crossing it."""
    if balance_before == 0:
        return False
    balance_after = balance_before + change
    same_side = balance_after * balance_before >= 0
    return same_side and abs(balance_after) < abs(balance_before)


async def record_settlement(
    session: AsyncSession,
    user: User,
    clock: Clock,
    household_id: uuid.UUID,
    data: SettlementCreate,
) -> SettlementView:
    me = await require_member(session, user, household_id, lock=True)
    if me.id not in (data.from_member_id, data.to_member_id):
        raise NotYourSettlementError("You can only record a settlement you are part of")

    people = {
        member_id: await repository.get_member(session, household_id, member_id)
        for member_id in (data.from_member_id, data.to_member_id)
    }
    if any(person is None for person in people.values()):
        raise InvalidSettlementError("Both people must be members of the household")

    # Someone who has left may only be paid off or pay off what they still owe, never more, so
    # their balance can't move away from zero after they were let go.
    current = {
        (row.member_id): row.amount_minor
        for row in await balances.member_balances(session, household_id)
        if row.currency == data.currency
    }
    changes = {data.from_member_id: data.amount_minor, data.to_member_id: -data.amount_minor}
    for member_id, person in people.items():
        has_left = person is not None and person.left_at is not None
        if has_left and not _moves_toward_zero(current.get(member_id, 0), changes[member_id]):
            raise InvalidSettlementError(
                "Someone in this settlement has left; a settlement can only reduce what is "
                "still owed to or by them"
            )

    occurred_on = data.occurred_on or today_in(parse_timezone(user.timezone), clock.now())
    settlement = await expenses.add_settlement(
        session,
        household_id=household_id,
        from_member_id=data.from_member_id,
        to_member_id=data.to_member_id,
        recorded_by_member_id=me.id,
        amount_minor=data.amount_minor,
        currency=data.currency,
        occurred_on=occurred_on,
    )
    await settlement_accounts.add_to_account(session, user, me.id, settlement, data)
    return _view(settlement, me.id)


async def add_settlement_to_account(
    session: AsyncSession,
    user: User,
    household_id: uuid.UUID,
    settlement_id: uuid.UUID,
    data: SettlementAccount,
) -> SettlementView:
    me = await require_member(session, user, household_id, lock=True)
    settlement = await expenses.get_settlement(session, household_id, settlement_id)
    if settlement is None:
        raise SettlementNotFoundError
    await settlement_accounts.add_to_account(session, user, me.id, settlement, data)
    return _view(settlement, me.id)


async def list_settlements(
    session: AsyncSession, user: User, household_id: uuid.UUID, *, limit: int, offset: int
) -> tuple[list[SettlementView], int]:
    me = await require_member(session, user, household_id)
    found, total = await expenses.list_settlements(
        session, household_id, limit=limit, offset=offset
    )
    return [_view(settlement, me.id) for settlement in found], total


async def delete_settlement(
    session: AsyncSession,
    user: User,
    store: ReceiptStore,
    household_id: uuid.UUID,
    settlement_id: uuid.UUID,
) -> None:
    """The recorder's own transaction goes with it, so the money is back in their account."""
    me = await require_member(session, user, household_id, lock=True)
    settlement = await expenses.get_settlement(session, household_id, settlement_id)
    if settlement is None:
        raise SettlementNotFoundError
    if settlement.recorded_by_member_id != me.id:
        raise NotYourSettlementError("Only the person who recorded a settlement can delete it")
    for member_id in (settlement.from_member_id, settlement.to_member_id):
        person = await repository.get_member(session, household_id, member_id)
        if person is None or person.left_at is not None:
            raise SettlementLockedError
    await settlement_accounts.remove_from_account(session, user, me.id, settlement, store)
    await expenses.delete_settlement(session, settlement)


async def get_balances(
    session: AsyncSession, user: User, household_id: uuid.UUID
) -> tuple[list[MemberBalance], list[CurrencyPayment]]:
    await require_member(session, user, household_id)
    rows = await balances.member_balances(session, household_id)
    return rows, balances.suggest_by_currency(rows)
