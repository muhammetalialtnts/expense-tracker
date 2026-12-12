from fastapi import APIRouter, Depends

from app.core.clock import ClockDep
from app.core.db import DbSession
from app.core.openapi import CONFLICT, NOT_FOUND, RATE_LIMITED, UNAUTHORIZED
from app.modules.auth.dependencies import CurrentUser
from app.modules.households import mappers, service
from app.modules.households.dependencies import limit_invite_attempts
from app.modules.households.schemas import HouseholdRead, InvitePreview, InviteToken

# The token goes in the request body, not the URL, so it stays out of access logs and history.
router = APIRouter(
    prefix="/household-invites",
    tags=["households"],
    dependencies=[Depends(limit_invite_attempts)],
)


@router.post(
    "/preview",
    response_model=InvitePreview,
    responses={**UNAUTHORIZED, **NOT_FOUND, **RATE_LIMITED},
)
async def preview_invite(
    data: InviteToken, user: CurrentUser, session: DbSession, clock: ClockDep
) -> InvitePreview:
    """What the person sees before joining. Unknown, expired, used and revoked invites all give
    the same `404 INVITE_NOT_FOUND`."""
    del user  # Signing in is required, but nothing here depends on who it is.
    household_name, invited_by_name = await service.preview_invite(session, clock, data.token)
    return InvitePreview(household_name=household_name, invited_by_name=invited_by_name)


@router.post(
    "/accept",
    response_model=HouseholdRead,
    responses={**UNAUTHORIZED, **NOT_FOUND, **CONFLICT, **RATE_LIMITED},
)
async def accept_invite(
    data: InviteToken, user: CurrentUser, session: DbSession, clock: ClockDep
) -> HouseholdRead:
    """Join the household. `409 ALREADY_MEMBER`, `HOUSEHOLD_FULL` or `TOO_MANY_HOUSEHOLDS` leave the
    invite unused."""
    return mappers.to_household_read(await service.accept_invite(session, user, clock, data.token))
