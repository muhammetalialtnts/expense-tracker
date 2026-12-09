import uuid

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import User
from app.modules.users.errors import EmailAlreadyRegisteredError

EMAIL_UNIQUE_CONSTRAINT = "uq_users_email"


def normalize_email(email: str) -> str:
    """Emails are matched case-insensitively, so they are stored trimmed and lower-cased."""
    return email.strip().lower()


async def create_user(
    session: AsyncSession,
    *,
    email: str,
    password_hash: str,
    name: str,
    default_currency: str | None = None,
    timezone: str | None = None,
) -> User:
    user = User(email=normalize_email(email), password_hash=password_hash, name=name)
    if default_currency is not None:
        user.default_currency = default_currency
    if timezone is not None:
        user.timezone = timezone
    try:
        # A savepoint, so a duplicate email doesn't abort the request's whole transaction.
        async with session.begin_nested():
            session.add(user)
    except IntegrityError as exc:
        if EMAIL_UNIQUE_CONSTRAINT in str(exc.orig):
            raise EmailAlreadyRegisteredError from exc
        raise
    await session.refresh(user)
    return user


async def get_user_by_id(session: AsyncSession, user_id: uuid.UUID) -> User | None:
    return await session.get(User, user_id)


async def get_user_by_email(session: AsyncSession, email: str) -> User | None:
    result = await session.execute(select(User).where(User.email == normalize_email(email)))
    return result.scalar_one_or_none()


async def delete_user(session: AsyncSession, user_id: uuid.UUID) -> None:
    """Delete the user; foreign keys with ON DELETE CASCADE remove everything they own."""
    await session.execute(delete(User).where(User.id == user_id))
