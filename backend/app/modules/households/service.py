"""Households, their members and invites. Expenses and settlements are in their own modules."""

import secrets
import uuid
from datetime import datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.core.security import hash_session_token
from app.models import Household, HouseholdInvite, HouseholdMember, User
from app.modules.households import balances, repository
from app.modules.households.access import require_member
from app.modules.households.errors import (
    AlreadyMemberError,
    BalanceNotZeroError,
    HouseholdFullError,
    HouseholdNotFoundError,
    InviteNotFoundError,
    TooManyHouseholdsError,
    TooManyInvitesError,
)
from app.modules.households.repository import HouseholdSummary
from app.modules.households.schemas import HouseholdCreate, HouseholdUpdate

MAX_ACTIVE_MEMBERS = 20
MAX_HOUSEHOLDS_PER_USER = 20
MAX_OPEN_INVITES = 20
INVITE_TTL = timedelta(days=7)
# 32 random bytes (256 bits): too many to guess, so the token alone is the secret.
INVITE_TOKEN_BYTES = 32


async def create_household(
    session: AsyncSession, user: User, clock: Clock, data: HouseholdCreate
) -> HouseholdSummary:
    if await repository.count_user_households(session, user.id) >= MAX_HOUSEHOLDS_PER_USER:
        raise TooManyHouseholdsError(MAX_HOUSEHOLDS_PER_USER)
    household = await repository.create_household(session, data.name)
    member = await repository.add_member(
        session,
        household_id=household.id,
        user_id=user.id,
        display_name=user.name,
        now=clock.now(),
    )
    return HouseholdSummary(household, member.id, member_count=1)


async def list_households(
    session: AsyncSession, user: User, *, limit: int, offset: int
) -> tuple[list[HouseholdSummary], int]:
    return await repository.list_user_households(session, user.id, limit=limit, offset=offset)


async def _summary(
    session: AsyncSession, household: Household, member: HouseholdMember
) -> HouseholdSummary:
    count = await repository.count_active_members(session, household.id)
    return HouseholdSummary(household, member.id, count)


async def get_household(
    session: AsyncSession, user: User, household_id: uuid.UUID
) -> tuple[HouseholdSummary, list[HouseholdMember]]:
    member = await require_member(session, user, household_id)
    household = await session.get(Household, household_id)
    if household is None:
        raise HouseholdNotFoundError
    members = await repository.list_members(session, household_id)
    return await _summary(session, household, member), members


async def rename_household(
    session: AsyncSession, user: User, household_id: uuid.UUID, data: HouseholdUpdate
) -> HouseholdSummary:
    member = await require_member(session, user, household_id, lock=True)
    household = await session.get(Household, household_id)
    if household is None:
        raise HouseholdNotFoundError
    household.name = data.name
    await session.flush()
    await session.refresh(household)
    return await _summary(session, household, member)


async def _remove_member(session: AsyncSession, member: HouseholdMember, now: datetime) -> None:
    """Mark the member as gone, freeze their expenses, and delete a household nobody is left in.

    The caller holds the household lock."""
    member.left_at = now
    await repository.detach_expenses_of_member(session, member.id)
    await session.flush()
    if await repository.count_active_members(session, member.household_id) == 0:
        await repository.delete_household(session, member.household_id)


async def leave_household(
    session: AsyncSession, user: User, clock: Clock, household_id: uuid.UUID
) -> None:
    """Leave once every balance is zero. The last person to leave deletes the household."""
    member = await require_member(session, user, household_id, lock=True)
    rows = await balances.member_balances(session, household_id)
    if any(row.member_id == member.id and row.amount_minor != 0 for row in rows):
        raise BalanceNotZeroError
    await _remove_member(session, member, clock.now())


async def leave_all_households(session: AsyncSession, user: User, clock: Clock) -> None:
    """Called when the user deletes their account, which must always work: balances are kept
    as they are (the member row stays with its name) and the others can settle with it."""
    memberships = await repository.get_active_memberships(session, user.id)
    for membership in sorted(memberships, key=lambda item: item.household_id):
        await repository.lock_household(session, membership.household_id)
        member = await repository.get_active_member(session, membership.household_id, user.id)
        if member is not None:
            await _remove_member(session, member, clock.now())


async def rename_in_households(session: AsyncSession, user: User) -> None:
    """Called when the user changes their profile name."""
    await repository.rename_memberships(session, user.id, user.name)


async def create_invite(
    session: AsyncSession, user: User, clock: Clock, household_id: uuid.UUID
) -> tuple[HouseholdInvite, str]:
    """The invite and its token. The token is returned only here; the database keeps its hash."""
    member = await require_member(session, user, household_id, lock=True)
    now = clock.now()
    if await repository.count_open_invites(session, household_id, now) >= MAX_OPEN_INVITES:
        raise TooManyInvitesError(MAX_OPEN_INVITES)
    token = secrets.token_urlsafe(INVITE_TOKEN_BYTES)
    invite = await repository.add_invite(
        session,
        household_id=household_id,
        invited_by_member_id=member.id,
        token_hash=hash_session_token(token),
        now=now,
        expires_at=now + INVITE_TTL,
    )
    return invite, token


async def list_invites(
    session: AsyncSession,
    user: User,
    clock: Clock,
    household_id: uuid.UUID,
    *,
    limit: int,
    offset: int,
) -> tuple[list[HouseholdInvite], int]:
    await require_member(session, user, household_id)
    return await repository.list_open_invites(
        session, household_id, clock.now(), limit=limit, offset=offset
    )


async def revoke_invite(
    session: AsyncSession, user: User, clock: Clock, household_id: uuid.UUID, invite_id: uuid.UUID
) -> None:
    await require_member(session, user, household_id)
    invite = await repository.get_invite(session, household_id, invite_id)
    now = clock.now()
    if invite is None or not _is_usable(invite, now):
        raise InviteNotFoundError
    invite.revoked_at = now
    await session.flush()


def _is_usable(invite: HouseholdInvite, now: datetime) -> bool:
    return invite.accepted_at is None and invite.revoked_at is None and invite.expires_at > now


async def _usable_invite(
    session: AsyncSession, token: str, now: datetime, *, lock: bool
) -> HouseholdInvite:
    invite = await repository.get_invite_by_token_hash(
        session, hash_session_token(token), lock=lock
    )
    if invite is None or not _is_usable(invite, now):
        raise InviteNotFoundError
    return invite


async def preview_invite(session: AsyncSession, clock: Clock, token: str) -> tuple[str, str]:
    """The household's name and who invited, and nothing else."""
    invite = await _usable_invite(session, token, clock.now(), lock=False)
    household = await session.get(Household, invite.household_id)
    inviter = await repository.get_member(session, invite.household_id, invite.invited_by_member_id)
    if household is None or inviter is None:
        raise InviteNotFoundError
    return household.name, inviter.display_name


async def accept_invite(
    session: AsyncSession, user: User, clock: Clock, token: str
) -> HouseholdSummary:
    """Join the household. The invite row is locked, so two people can't both use it."""
    now = clock.now()
    invite = await _usable_invite(session, token, now, lock=True)
    household = await repository.lock_household(session, invite.household_id)
    if household is None:
        raise InviteNotFoundError

    existing = await repository.get_member_of_user(session, household.id, user.id)
    if existing is not None and existing.left_at is None:
        raise AlreadyMemberError
    if await repository.count_user_households(session, user.id) >= MAX_HOUSEHOLDS_PER_USER:
        raise TooManyHouseholdsError(MAX_HOUSEHOLDS_PER_USER)
    if await repository.count_active_members(session, household.id) >= MAX_ACTIVE_MEMBERS:
        raise HouseholdFullError(MAX_ACTIVE_MEMBERS)

    if existing is None:
        member = await repository.add_member(
            session, household_id=household.id, user_id=user.id, display_name=user.name, now=now
        )
    else:
        # Coming back: the same member row, so old expenses and balances stay with this person.
        member = existing
        member.left_at = None
        member.display_name = user.name
    invite.accepted_at = now
    await session.flush()
    return await _summary(session, household, member)
