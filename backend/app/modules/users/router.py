"""`/me`: the signed-in user's profile and account settings."""

from http import HTTPStatus

from fastapi import APIRouter, Depends, Response

from app.core.clock import ClockDep
from app.core.config import SettingsDep
from app.core.db import DbSession
from app.core.openapi import BAD_REQUEST, RATE_LIMITED, UNAUTHORIZED
from app.modules.auth.cookies import clear_session_cookie
from app.modules.auth.dependencies import CurrentUser, SessionToken, limit_auth_attempts
from app.modules.receipts.dependencies import ReceiptStoreDep
from app.modules.users import service
from app.modules.users.schemas import AccountDelete, PasswordChange, UserRead, UserUpdate

router = APIRouter(prefix="/me", tags=["users"])


@router.patch("", response_model=UserRead, responses=UNAUTHORIZED)
async def update_me(data: UserUpdate, user: CurrentUser, session: DbSession) -> UserRead:
    updated = await service.update_profile(session, user, data)
    return UserRead.model_validate(updated)


@router.post("/setup-complete", response_model=UserRead, responses=UNAUTHORIZED)
async def complete_my_setup(user: CurrentUser, session: DbSession, clock: ClockDep) -> UserRead:
    """Marks the first-time setup as finished or skipped. Safe to call more than once."""
    updated = await service.complete_setup(session, user, clock)
    return UserRead.model_validate(updated)


@router.post(
    "/password",
    status_code=HTTPStatus.NO_CONTENT,
    # Rate limited like login, so a stolen session can't be used to guess the password.
    dependencies=[Depends(limit_auth_attempts)],
    responses={**UNAUTHORIZED, **BAD_REQUEST, **RATE_LIMITED},
)
async def change_my_password(
    data: PasswordChange, user: CurrentUser, session: DbSession, token: SessionToken
) -> None:
    """Changes the password and signs out all other sessions."""
    await service.change_password(session, user, data, current_token=token)


@router.delete(
    "",
    status_code=HTTPStatus.NO_CONTENT,
    dependencies=[Depends(limit_auth_attempts)],
    responses={**UNAUTHORIZED, **BAD_REQUEST, **RATE_LIMITED},
)
async def delete_me(
    data: AccountDelete,
    response: Response,
    user: CurrentUser,
    session: DbSession,
    settings: SettingsDep,
    store: ReceiptStoreDep,
    clock: ClockDep,
) -> None:
    """Permanently deletes the account and all of its data, and clears the session cookie."""
    await service.delete_account(session, user, store, data, clock)
    clear_session_cookie(response, settings)
