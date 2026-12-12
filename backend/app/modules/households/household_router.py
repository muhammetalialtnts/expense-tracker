import uuid
from http import HTTPStatus

from fastapi import APIRouter

from app.core.clock import ClockDep
from app.core.db import DbSession
from app.core.openapi import CONFLICT, NOT_FOUND, UNAUTHORIZED, UNPROCESSABLE
from app.core.pagination import Page, PageMeta, PageParamsDep
from app.modules.auth.dependencies import CurrentUser
from app.modules.households import mappers, service
from app.modules.households.schemas import (
    HouseholdCreate,
    HouseholdDetail,
    HouseholdRead,
    HouseholdUpdate,
    InviteCreated,
    InviteRead,
)

router = APIRouter(prefix="/households", tags=["households"])


@router.get("", response_model=Page[HouseholdRead], responses=UNAUTHORIZED)
async def list_households(
    user: CurrentUser, session: DbSession, page: PageParamsDep
) -> Page[HouseholdRead]:
    """The households you are an active member of, by name."""
    found, total = await service.list_households(
        session, user, limit=page.page_size, offset=page.offset
    )
    return Page(
        data=[mappers.to_household_read(summary) for summary in found],
        meta=PageMeta(page=page.page, page_size=page.page_size, total=total),
    )


@router.post(
    "",
    response_model=HouseholdRead,
    status_code=HTTPStatus.CREATED,
    responses={**UNAUTHORIZED, **CONFLICT, **UNPROCESSABLE},
)
async def create_household(
    data: HouseholdCreate, user: CurrentUser, session: DbSession, clock: ClockDep
) -> HouseholdRead:
    """You become its first member, named after your profile name."""
    return mappers.to_household_read(await service.create_household(session, user, clock, data))


@router.get(
    "/{household_id}",
    response_model=HouseholdDetail,
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def get_household(
    household_id: uuid.UUID, user: CurrentUser, session: DbSession
) -> HouseholdDetail:
    """The household and all its members, past ones too (old expenses still name them)."""
    summary, members = await service.get_household(session, user, household_id)
    return mappers.to_household_detail(summary, members, user)


@router.patch(
    "/{household_id}",
    response_model=HouseholdRead,
    responses={**UNAUTHORIZED, **NOT_FOUND, **UNPROCESSABLE},
)
async def rename_household(
    household_id: uuid.UUID, data: HouseholdUpdate, user: CurrentUser, session: DbSession
) -> HouseholdRead:
    """Any active member can rename the household."""
    return mappers.to_household_read(
        await service.rename_household(session, user, household_id, data)
    )


@router.post(
    "/{household_id}/leave",
    status_code=HTTPStatus.NO_CONTENT,
    responses={**UNAUTHORIZED, **NOT_FOUND, **CONFLICT},
)
async def leave_household(
    household_id: uuid.UUID, user: CurrentUser, session: DbSession, clock: ClockDep
) -> None:
    """Leave the household. `409 BALANCE_NOT_ZERO` unless you owe nothing and are owed nothing in
    every currency. The last person to leave deletes the household and its data."""
    await service.leave_household(session, user, clock, household_id)


@router.get(
    "/{household_id}/invites",
    response_model=Page[InviteRead],
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def list_invites(
    household_id: uuid.UUID,
    user: CurrentUser,
    session: DbSession,
    clock: ClockDep,
    page: PageParamsDep,
) -> Page[InviteRead]:
    """Open invites (not used, revoked or expired), newest first. Tokens are never shown again."""
    found, total = await service.list_invites(
        session, user, clock, household_id, limit=page.page_size, offset=page.offset
    )
    return Page(
        data=[mappers.to_invite_read(invite) for invite in found],
        meta=PageMeta(page=page.page, page_size=page.page_size, total=total),
    )


@router.post(
    "/{household_id}/invites",
    response_model=InviteCreated,
    status_code=HTTPStatus.CREATED,
    responses={**UNAUTHORIZED, **NOT_FOUND, **CONFLICT},
)
async def create_invite(
    household_id: uuid.UUID, user: CurrentUser, session: DbSession, clock: ClockDep
) -> InviteCreated:
    """A single-use invite valid for 7 days. The `token` is in this response only: the invite link
    is built from it."""
    invite, token = await service.create_invite(session, user, clock, household_id)
    return InviteCreated(id=invite.id, token=token, expires_at=invite.expires_at)


@router.delete(
    "/{household_id}/invites/{invite_id}",
    status_code=HTTPStatus.NO_CONTENT,
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def revoke_invite(
    household_id: uuid.UUID,
    invite_id: uuid.UUID,
    user: CurrentUser,
    session: DbSession,
    clock: ClockDep,
) -> None:
    await service.revoke_invite(session, user, clock, household_id, invite_id)
