"""Database access for households, members and invites.

This module is the one deliberate exception to "every query is filtered by user_id": a household's
data belongs to its members, not to one user. Access is decided in one place instead
(`access.require_member`), and every query for a household's data is filtered by `household_id`.
"""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import ColumnElement, delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.live_updates import mark_affected
from app.models import Household, HouseholdInvite, HouseholdMember, SharedExpense

# Reloads rows that are already in the session, so a lock is followed by fresh values.
_REFRESH = {"populate_existing": True}


@dataclass(frozen=True)
class HouseholdSummary:
    household: Household
    my_member_id: uuid.UUID
    member_count: int


async def create_household(session: AsyncSession, name: str) -> Household:
    household = Household(name=name)
    session.add(household)
    await session.flush()
    await session.refresh(household)
    return household


async def lock_household(session: AsyncSession, household_id: uuid.UUID) -> Household | None:
    """Take the household's row lock. Everything that changes members, expenses or settlements
    holds it, so those changes (and the leave check) happen one at a time. That also makes it the
    place to mark the members as affected, for live updates."""
    statement = (
        select(Household)
        .where(Household.id == household_id)
        .with_for_update()
        .execution_options(**_REFRESH)
    )
    household = (await session.execute(statement)).scalar_one_or_none()
    mark_affected(session, await _active_user_ids(session, household_id))
    return household


async def _active_user_ids(session: AsyncSession, household_id: uuid.UUID) -> Sequence[uuid.UUID]:
    statement = select(HouseholdMember.user_id).where(
        HouseholdMember.household_id == household_id,
        HouseholdMember.user_id.is_not(None),
        HouseholdMember.left_at.is_(None),
    )
    return [user_id for user_id in await session.scalars(statement) if user_id is not None]


async def delete_household(session: AsyncSession, household_id: uuid.UUID) -> None:
    await session.execute(delete(Household).where(Household.id == household_id))


async def get_active_member(
    session: AsyncSession, household_id: uuid.UUID, user_id: uuid.UUID
) -> HouseholdMember | None:
    statement = (
        select(HouseholdMember)
        .where(
            HouseholdMember.household_id == household_id,
            HouseholdMember.user_id == user_id,
            HouseholdMember.left_at.is_(None),
        )
        .execution_options(**_REFRESH)
    )
    return (await session.execute(statement)).scalar_one_or_none()


async def get_member_of_user(
    session: AsyncSession, household_id: uuid.UUID, user_id: uuid.UUID
) -> HouseholdMember | None:
    """The user's row in the household, active or not (a returning member reuses it)."""
    statement = select(HouseholdMember).where(
        HouseholdMember.household_id == household_id, HouseholdMember.user_id == user_id
    )
    return (await session.execute(statement)).scalar_one_or_none()


async def get_member(
    session: AsyncSession, household_id: uuid.UUID, member_id: uuid.UUID
) -> HouseholdMember | None:
    """Any member row of this household, active or not."""
    statement = select(HouseholdMember).where(
        HouseholdMember.household_id == household_id, HouseholdMember.id == member_id
    )
    return (await session.execute(statement)).scalar_one_or_none()


async def get_active_members(
    session: AsyncSession, household_id: uuid.UUID, member_ids: list[uuid.UUID]
) -> list[HouseholdMember]:
    statement = select(HouseholdMember).where(
        HouseholdMember.household_id == household_id,
        HouseholdMember.id.in_(member_ids),
        HouseholdMember.left_at.is_(None),
    )
    return list((await session.scalars(statement)).all())


async def list_members(session: AsyncSession, household_id: uuid.UUID) -> list[HouseholdMember]:
    statement = (
        select(HouseholdMember)
        .where(HouseholdMember.household_id == household_id)
        .order_by(HouseholdMember.joined_at, HouseholdMember.id)
    )
    return list((await session.scalars(statement)).all())


async def add_member(
    session: AsyncSession,
    *,
    household_id: uuid.UUID,
    user_id: uuid.UUID,
    display_name: str,
    now: datetime,
) -> HouseholdMember:
    member = HouseholdMember(
        household_id=household_id, user_id=user_id, display_name=display_name, joined_at=now
    )
    session.add(member)
    await session.flush()
    await session.refresh(member)
    return member


async def count_active_members(session: AsyncSession, household_id: uuid.UUID) -> int:
    statement = select(func.count()).where(
        HouseholdMember.household_id == household_id, HouseholdMember.left_at.is_(None)
    )
    return (await session.execute(statement)).scalar_one()


async def count_user_households(session: AsyncSession, user_id: uuid.UUID) -> int:
    statement = select(func.count()).where(
        HouseholdMember.user_id == user_id, HouseholdMember.left_at.is_(None)
    )
    return (await session.execute(statement)).scalar_one()


async def list_user_households(
    session: AsyncSession, user_id: uuid.UUID, *, limit: int, offset: int
) -> tuple[list[HouseholdSummary], int]:
    other = HouseholdMember.__table__.alias("other_member")
    member_count = (
        select(func.count())
        .where(other.c.household_id == Household.id, other.c.left_at.is_(None))
        .scalar_subquery()
    )
    query = (
        select(Household, HouseholdMember.id, member_count)
        .join(HouseholdMember, HouseholdMember.household_id == Household.id)
        .where(HouseholdMember.user_id == user_id, HouseholdMember.left_at.is_(None))
    )
    total = (await session.execute(select(func.count()).select_from(query.subquery()))).scalar_one()
    rows = await session.execute(
        query.order_by(Household.name, Household.id).limit(limit).offset(offset)
    )
    return [HouseholdSummary(*row) for row in rows], total


async def detach_expenses_of_member(session: AsyncSession, member_id: uuid.UUID) -> None:
    """Freeze the member's shared expenses: their transactions no longer drive them."""
    await session.execute(
        update(SharedExpense)
        .where(SharedExpense.payer_member_id == member_id, SharedExpense.transaction_id.isnot(None))
        .values(transaction_id=None)
    )


async def get_active_memberships(
    session: AsyncSession, user_id: uuid.UUID
) -> list[HouseholdMember]:
    statement = select(HouseholdMember).where(
        HouseholdMember.user_id == user_id, HouseholdMember.left_at.is_(None)
    )
    return list((await session.scalars(statement)).all())


async def rename_memberships(session: AsyncSession, user_id: uuid.UUID, name: str) -> None:
    """Show the user's new name in the households they are in."""
    await session.execute(
        update(HouseholdMember)
        .where(HouseholdMember.user_id == user_id, HouseholdMember.left_at.is_(None))
        .values(display_name=name)
    )


async def add_invite(
    session: AsyncSession,
    *,
    household_id: uuid.UUID,
    invited_by_member_id: uuid.UUID,
    token_hash: str,
    now: datetime,
    expires_at: datetime,
) -> HouseholdInvite:
    invite = HouseholdInvite(
        household_id=household_id,
        invited_by_member_id=invited_by_member_id,
        token_hash=token_hash,
        created_at=now,
        expires_at=expires_at,
    )
    session.add(invite)
    await session.flush()
    return invite


async def get_invite_by_token_hash(
    session: AsyncSession, token_hash: str, *, lock: bool = False
) -> HouseholdInvite | None:
    """With `lock`, the row stays locked until the request ends: two people can't use one invite."""
    statement = (
        select(HouseholdInvite)
        .where(HouseholdInvite.token_hash == token_hash)
        .execution_options(**_REFRESH)
    )
    if lock:
        statement = statement.with_for_update()
    return (await session.execute(statement)).scalar_one_or_none()


async def get_invite(
    session: AsyncSession, household_id: uuid.UUID, invite_id: uuid.UUID
) -> HouseholdInvite | None:
    statement = (
        select(HouseholdInvite)
        .where(HouseholdInvite.household_id == household_id, HouseholdInvite.id == invite_id)
        .with_for_update()
        .execution_options(**_REFRESH)
    )
    return (await session.execute(statement)).scalar_one_or_none()


def _is_open(now: datetime) -> tuple[ColumnElement[bool], ...]:
    return (
        HouseholdInvite.accepted_at.is_(None),
        HouseholdInvite.revoked_at.is_(None),
        HouseholdInvite.expires_at > now,
    )


async def count_open_invites(session: AsyncSession, household_id: uuid.UUID, now: datetime) -> int:
    statement = select(func.count()).where(
        HouseholdInvite.household_id == household_id, *_is_open(now)
    )
    return (await session.execute(statement)).scalar_one()


async def list_open_invites(
    session: AsyncSession, household_id: uuid.UUID, now: datetime, *, limit: int, offset: int
) -> tuple[list[HouseholdInvite], int]:
    total = await count_open_invites(session, household_id, now)
    statement = (
        select(HouseholdInvite)
        .where(HouseholdInvite.household_id == household_id, *_is_open(now))
        .order_by(HouseholdInvite.created_at.desc(), HouseholdInvite.id)
        .limit(limit)
        .offset(offset)
    )
    return list((await session.scalars(statement)).all()), total
