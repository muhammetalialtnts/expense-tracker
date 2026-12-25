import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import EmailSettings


async def get_settings_of(session: AsyncSession, user_id: uuid.UUID) -> EmailSettings | None:
    return await session.get(EmailSettings, user_id)


async def get_by_confirm_token(session: AsyncSession, token_hash: str) -> EmailSettings | None:
    """Not filtered by user: the link may be opened where nobody is signed in."""
    statement = select(EmailSettings).where(EmailSettings.confirm_token_hash == token_hash)
    return (await session.scalars(statement)).one_or_none()


async def get_by_unsubscribe_token(session: AsyncSession, token: str) -> EmailSettings | None:
    """Not filtered by user, for the same reason."""
    statement = select(EmailSettings).where(EmailSettings.unsubscribe_token == token)
    return (await session.scalars(statement)).one_or_none()
