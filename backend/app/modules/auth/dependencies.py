"""`CurrentUser` for protected routes, and the login/register rate limit."""

from typing import Annotated

from fastapi import Depends, Request, Response

from app.core.clock import ClockDep
from app.core.config import SettingsDep
from app.core.db import DbSession
from app.core.live_updates import announce_changes
from app.core.rate_limit import RateLimiter
from app.models import User
from app.modules.auth import service
from app.modules.auth.cookies import set_session_cookie
from app.modules.auth.errors import NotAuthenticatedError

UNKNOWN_CLIENT = "unknown"


def get_session_token(request: Request, settings: SettingsDep) -> str | None:
    return request.cookies.get(settings.session_cookie_name) or None


SessionToken = Annotated[str | None, Depends(get_session_token)]


async def get_current_user(
    request: Request,
    response: Response,
    session: DbSession,
    settings: SettingsDep,
    clock: ClockDep,
    token: SessionToken,
) -> User:
    """The signed-in user, or 401. Refreshes the cookie when the session was renewed, and
    tells the user's other devices once a change is saved."""
    if token is None:
        raise NotAuthenticatedError
    now = clock.now()
    authenticated = await service.authenticate(session, token, now=now, ttl=settings.session_ttl)
    if authenticated is None:
        raise NotAuthenticatedError
    if authenticated.renewed_until is not None:
        set_session_cookie(response, settings, token, authenticated.renewed_until, now)
    announce_changes(request, session, authenticated.user.id)
    return authenticated.user


CurrentUser = Annotated[User, Depends(get_current_user)]


def get_client_ip(request: Request, settings: SettingsDep) -> str:
    """The visitor's address. Behind a proxy the connection itself comes from the proxy, which
    would put everyone under one limit, so the header the proxy sets is used there."""
    if settings.client_ip_header and (ip := request.headers.get(settings.client_ip_header)):
        return ip.strip()
    return request.client.host if request.client else UNKNOWN_CLIENT


ClientIp = Annotated[str, Depends(get_client_ip)]


async def limit_auth_attempts(request: Request, clock: ClockDep, client_ip: ClientIp) -> None:
    """Count a login/register attempt for the client's IP; 429 once over the limit."""
    limiter: RateLimiter = request.app.state.auth_rate_limiter
    await limiter.hit(request.app.state.session_factory, client_ip, clock.now())
