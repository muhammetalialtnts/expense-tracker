"""Registration, login, logout and resolving the user behind a session token."""

from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import (
    burn_password_check,
    generate_session_token,
    hash_password,
    hash_session_token,
    password_needs_rehash,
    verify_password,
)
from app.models import User
from app.modules.auth import repository as sessions
from app.modules.auth.errors import InvalidCredentialsError
from app.modules.auth.schemas import LoginRequest, RegisterRequest
from app.modules.categories import repository as categories
from app.modules.users import repository as users


@dataclass(frozen=True)
class SignedIn:
    user: User
    token: str
    expires_at: datetime


async def _start_session(
    session: AsyncSession, user: User, now: datetime, ttl: timedelta
) -> SignedIn:
    token = generate_session_token()
    expires_at = now + ttl
    await sessions.create_session(
        session, user_id=user.id, token_hash=hash_session_token(token), expires_at=expires_at
    )
    return SignedIn(user=user, token=token, expires_at=expires_at)


async def register(
    session: AsyncSession, data: RegisterRequest, *, now: datetime, ttl: timedelta
) -> SignedIn:
    """Create the account with the default categories and sign the new user in."""
    user = await users.create_user(
        session,
        email=data.email,
        password_hash=hash_password(data.password),
        name=data.name,
    )
    await categories.create_default_categories(session, user.id, data.language)
    return await _start_session(session, user, now, ttl)


async def login(
    session: AsyncSession, data: LoginRequest, *, now: datetime, ttl: timedelta
) -> SignedIn:
    user = await users.get_user_by_email(session, data.email)
    if user is None:
        burn_password_check(data.password)
        raise InvalidCredentialsError
    if not verify_password(user.password_hash, data.password):
        raise InvalidCredentialsError
    if password_needs_rehash(user.password_hash):
        user.password_hash = hash_password(data.password)
    return await _start_session(session, user, now, ttl)


async def logout(session: AsyncSession, token: str) -> None:
    active = await sessions.get_session_by_token_hash(session, hash_session_token(token))
    if active is not None:
        await sessions.delete_session(session, active.id)


@dataclass(frozen=True)
class Authenticated:
    user: User
    renewed_until: datetime | None
    """Set when the session was extended, so the caller can refresh the cookie."""


async def authenticate(
    session: AsyncSession, token: str, *, now: datetime, ttl: timedelta
) -> Authenticated | None:
    """The user for a session token, renewing the session once half its lifetime has passed."""
    active = await sessions.get_active_session(session, hash_session_token(token), now)
    if active is None:
        return None
    renewed_until = None
    if active.expires_at - now < ttl / 2:
        renewed_until = now + ttl
        active.expires_at = renewed_until
    return Authenticated(user=active.user, renewed_until=renewed_until)
