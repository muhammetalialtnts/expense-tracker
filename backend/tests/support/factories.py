"""Helpers that insert valid rows with sensible defaults; override only what a test cares about."""

import itertools

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import User
from app.modules.users.repository import create_user

# Tests never hash real passwords here; auth tests (T-011) hash their own.
FAKE_PASSWORD_HASH = "$argon2id$v=19$m=65536,t=3,p=4$fake$fake"

_sequence = itertools.count(1)


async def make_user(
    session: AsyncSession,
    *,
    email: str | None = None,
    name: str = "Test User",
    default_currency: str | None = None,
    timezone: str | None = None,
) -> User:
    return await create_user(
        session,
        email=email or f"user{next(_sequence)}@example.com",
        password_hash=FAKE_PASSWORD_HASH,
        name=name,
        default_currency=default_currency,
        timezone=timezone,
    )
