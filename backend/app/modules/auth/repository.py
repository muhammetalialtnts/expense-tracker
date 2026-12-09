"""Database access for sessions. Callers pass token *hashes*; raw tokens never reach the DB."""

import uuid
from datetime import datetime

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.models import UserSession


async def create_session(
    session: AsyncSession,
    *,
    user_id: uuid.UUID,
    token_hash: str,
    expires_at: datetime,
) -> UserSession:
    user_session = UserSession(user_id=user_id, token_hash=token_hash, expires_at=expires_at)
    session.add(user_session)
    await session.flush()
    await session.refresh(user_session)
    return user_session


async def get_active_session(
    session: AsyncSession,
    token_hash: str,
    now: datetime,
) -> UserSession | None:
    """The unexpired session for this token hash, with its user loaded."""
    result = await session.execute(
        select(UserSession)
        .options(joinedload(UserSession.user))
        .where(UserSession.token_hash == token_hash, UserSession.expires_at > now)
    )
    return result.scalar_one_or_none()


async def get_session_by_token_hash(session: AsyncSession, token_hash: str) -> UserSession | None:
    """The session for this token hash, expired or not (e.g. to delete it on logout)."""
    result = await session.execute(select(UserSession).where(UserSession.token_hash == token_hash))
    return result.scalar_one_or_none()


async def delete_session(session: AsyncSession, session_id: uuid.UUID) -> None:
    await session.execute(delete(UserSession).where(UserSession.id == session_id))


async def delete_user_sessions(
    session: AsyncSession,
    user_id: uuid.UUID,
    *,
    keep_session_id: uuid.UUID | None = None,
) -> int:
    """Delete all of a user's sessions (e.g. after a password change), optionally keeping one."""
    statement = delete(UserSession).where(UserSession.user_id == user_id)
    if keep_session_id is not None:
        statement = statement.where(UserSession.id != keep_session_id)
    deleted = await session.scalars(statement.returning(UserSession.id))
    return len(deleted.all())


async def delete_expired_sessions(session: AsyncSession, now: datetime) -> int:
    statement = delete(UserSession).where(UserSession.expires_at <= now)
    deleted = await session.scalars(statement.returning(UserSession.id))
    return len(deleted.all())
