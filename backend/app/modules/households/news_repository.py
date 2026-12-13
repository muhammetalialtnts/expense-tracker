"""What other members did that concerns one user, for their notifications.

Every query starts from the user's own active membership, so nothing from a household they are not
in (any more) is ever returned."""

import uuid
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.models import (
    Household,
    HouseholdMember,
    HouseholdSettlement,
    SharedExpense,
    SharedExpenseShare,
)

_me = aliased(HouseholdMember, name="me")
_other = aliased(HouseholdMember, name="other")


@dataclass(frozen=True)
class WaitingPayment:
    """A settlement someone else recorded that the user has not put in an account yet."""

    settlement: HouseholdSettlement
    household_name: str
    other_name: str
    is_receiver: bool


@dataclass(frozen=True)
class SharedWithUser:
    expense: SharedExpense
    payer_name: str
    share_minor: int


@dataclass(frozen=True)
class Arrival:
    member: HouseholdMember
    household_name: str


async def list_waiting_payments(session: AsyncSession, user_id: uuid.UUID) -> list[WaitingPayment]:
    received = and_(
        HouseholdSettlement.to_member_id == _me.id,
        HouseholdSettlement.to_transaction_id.is_(None),
        _other.id == HouseholdSettlement.from_member_id,
    )
    sent = and_(
        HouseholdSettlement.from_member_id == _me.id,
        HouseholdSettlement.from_transaction_id.is_(None),
        _other.id == HouseholdSettlement.to_member_id,
    )
    statement = (
        select(HouseholdSettlement, Household.name, _other.display_name, _me.id)
        .join(_me, _me.household_id == HouseholdSettlement.household_id)
        .join(_other, or_(received, sent))
        .join(Household, Household.id == HouseholdSettlement.household_id)
        .where(
            _me.user_id == user_id,
            _me.left_at.is_(None),
            HouseholdSettlement.recorded_by_member_id != _me.id,
        )
    )
    return [
        WaitingPayment(
            settlement, household_name, other_name, is_receiver=settlement.to_member_id == my_id
        )
        for settlement, household_name, other_name, my_id in (await session.execute(statement))
    ]


async def list_expenses_shared_with(
    session: AsyncSession, user_id: uuid.UUID, *, since: datetime
) -> list[SharedWithUser]:
    """Expenses others paid since then in which the user has a share."""
    statement = (
        select(SharedExpense, _other.display_name, SharedExpenseShare.amount_minor)
        .join(SharedExpenseShare, SharedExpenseShare.shared_expense_id == SharedExpense.id)
        .join(_me, _me.id == SharedExpenseShare.member_id)
        .join(_other, _other.id == SharedExpense.payer_member_id)
        .where(
            _me.user_id == user_id,
            _me.left_at.is_(None),
            SharedExpense.payer_member_id != _me.id,
            SharedExpenseShare.amount_minor > 0,
            SharedExpense.created_at >= since,
        )
    )
    return [SharedWithUser(*row) for row in (await session.execute(statement))]


async def list_arrivals(
    session: AsyncSession, user_id: uuid.UUID, *, since: datetime
) -> list[Arrival]:
    """People who joined the user's households since then, after the user did."""
    statement = (
        select(_other, Household.name)
        .join(_me, _me.household_id == _other.household_id)
        .join(Household, Household.id == _other.household_id)
        .where(
            _me.user_id == user_id,
            _me.left_at.is_(None),
            _other.left_at.is_(None),
            _other.joined_at > _me.joined_at,
            _other.joined_at >= since,
        )
    )
    return [Arrival(*row) for row in (await session.execute(statement))]
