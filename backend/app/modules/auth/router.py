from http import HTTPStatus
from typing import Any

from fastapi import APIRouter, Depends, Response

from app.core.clock import ClockDep
from app.core.config import SettingsDep
from app.core.db import DbSession
from app.core.errors import ErrorResponse
from app.modules.auth import service
from app.modules.auth.cookies import clear_session_cookie, set_session_cookie
from app.modules.auth.dependencies import CurrentUser, SessionToken, limit_auth_attempts
from app.modules.auth.schemas import LoginRequest, RegisterRequest
from app.modules.users.schemas import UserRead

router = APIRouter(prefix="/auth", tags=["auth"])

# FastAPI types `responses` loosely, as dict[int | str, dict[str, Any]].
OpenApiResponses = dict[int | str, dict[str, Any]]
RATE_LIMITED: OpenApiResponses = {HTTPStatus.TOO_MANY_REQUESTS: {"model": ErrorResponse}}
UNAUTHORIZED: OpenApiResponses = {HTTPStatus.UNAUTHORIZED: {"model": ErrorResponse}}
CONFLICT: OpenApiResponses = {HTTPStatus.CONFLICT: {"model": ErrorResponse}}


@router.post(
    "/register",
    response_model=UserRead,
    status_code=HTTPStatus.CREATED,
    dependencies=[Depends(limit_auth_attempts)],
    responses={**CONFLICT, **RATE_LIMITED},
)
async def register(
    data: RegisterRequest,
    response: Response,
    session: DbSession,
    settings: SettingsDep,
    clock: ClockDep,
) -> UserRead:
    now = clock.now()
    signed_in = await service.register(session, data, now=now, ttl=settings.session_ttl)
    set_session_cookie(response, settings, signed_in.token, signed_in.expires_at, now)
    return UserRead.model_validate(signed_in.user)


@router.post(
    "/login",
    response_model=UserRead,
    dependencies=[Depends(limit_auth_attempts)],
    responses={**UNAUTHORIZED, **RATE_LIMITED},
)
async def login(
    data: LoginRequest,
    response: Response,
    session: DbSession,
    settings: SettingsDep,
    clock: ClockDep,
) -> UserRead:
    now = clock.now()
    signed_in = await service.login(session, data, now=now, ttl=settings.session_ttl)
    set_session_cookie(response, settings, signed_in.token, signed_in.expires_at, now)
    return UserRead.model_validate(signed_in.user)


@router.post("/logout", status_code=HTTPStatus.NO_CONTENT)
async def logout(
    response: Response, session: DbSession, settings: SettingsDep, token: SessionToken
) -> None:
    """Ends the current session. Succeeds even when not signed in, so it is safe to repeat."""
    if token is not None:
        await service.logout(session, token)
    clear_session_cookie(response, settings)


@router.get("/me", response_model=UserRead, responses=UNAUTHORIZED)
async def me(user: CurrentUser) -> UserRead:
    return UserRead.model_validate(user)
