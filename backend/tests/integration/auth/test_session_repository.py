import hashlib
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import User, UserSession
from app.modules.auth.repository import (
    create_session,
    delete_expired_sessions,
    delete_session,
    delete_user_sessions,
    get_active_session,
)
from tests.support.factories import make_user

NOW = datetime(2026, 1, 15, 12, 0, tzinfo=UTC)
IN_A_WEEK = NOW + timedelta(days=7)


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


async def _count_sessions(db_session: AsyncSession) -> int:
    return (await db_session.execute(select(func.count()).select_from(UserSession))).scalar_one()


async def test_create_and_find_active_session(db_session: AsyncSession) -> None:
    user = await make_user(db_session)
    created = await create_session(
        db_session, user_id=user.id, token_hash=token_hash("a"), expires_at=IN_A_WEEK
    )

    found = await get_active_session(db_session, token_hash("a"), NOW)

    assert found == created
    assert found is not None
    assert found.user == user
    assert found.created_at.tzinfo is not None


async def test_expired_or_unknown_sessions_are_not_found(db_session: AsyncSession) -> None:
    user = await make_user(db_session)
    await create_session(db_session, user_id=user.id, token_hash=token_hash("a"), expires_at=NOW)

    assert await get_active_session(db_session, token_hash("a"), NOW) is None
    assert await get_active_session(db_session, token_hash("a"), NOW - timedelta(seconds=1))
    assert await get_active_session(db_session, token_hash("unknown"), NOW) is None


async def test_token_hashes_are_unique(db_session: AsyncSession) -> None:
    user = await make_user(db_session)
    await create_session(db_session, user_id=user.id, token_hash=token_hash("a"), expires_at=NOW)

    with pytest.raises(IntegrityError, match="uq_sessions_token_hash"):
        async with db_session.begin_nested():
            await create_session(
                db_session, user_id=user.id, token_hash=token_hash("a"), expires_at=NOW
            )


async def test_token_hash_must_be_a_sha256_hex_digest(db_session: AsyncSession) -> None:
    user = await make_user(db_session)

    with pytest.raises(IntegrityError, match="ck_sessions_token_hash_length"):
        async with db_session.begin_nested():
            await create_session(db_session, user_id=user.id, token_hash="short", expires_at=NOW)


async def test_delete_session(db_session: AsyncSession) -> None:
    user = await make_user(db_session)
    created = await create_session(
        db_session, user_id=user.id, token_hash=token_hash("a"), expires_at=IN_A_WEEK
    )

    await delete_session(db_session, created.id)

    assert await get_active_session(db_session, token_hash("a"), NOW) is None


async def test_delete_user_sessions_can_keep_the_current_one(db_session: AsyncSession) -> None:
    user = await make_user(db_session)
    other_user = await make_user(db_session)
    current = await create_session(
        db_session, user_id=user.id, token_hash=token_hash("a"), expires_at=IN_A_WEEK
    )
    await create_session(
        db_session, user_id=user.id, token_hash=token_hash("b"), expires_at=IN_A_WEEK
    )
    await create_session(
        db_session, user_id=other_user.id, token_hash=token_hash("c"), expires_at=IN_A_WEEK
    )

    deleted = await delete_user_sessions(db_session, user.id, keep_session_id=current.id)

    assert deleted == 1
    assert await get_active_session(db_session, token_hash("a"), NOW) is not None
    assert await get_active_session(db_session, token_hash("b"), NOW) is None
    assert await get_active_session(db_session, token_hash("c"), NOW) is not None


async def test_delete_expired_sessions(db_session: AsyncSession) -> None:
    user = await make_user(db_session)
    await create_session(db_session, user_id=user.id, token_hash=token_hash("old"), expires_at=NOW)
    await create_session(
        db_session, user_id=user.id, token_hash=token_hash("new"), expires_at=IN_A_WEEK
    )

    assert await delete_expired_sessions(db_session, NOW) == 1
    assert await _count_sessions(db_session) == 1


async def test_deleting_a_user_deletes_their_sessions(db_session: AsyncSession) -> None:
    user = await make_user(db_session)
    await create_session(
        db_session, user_id=user.id, token_hash=token_hash("a"), expires_at=IN_A_WEEK
    )

    await db_session.delete(await db_session.get_one(User, user.id))
    await db_session.flush()

    assert await _count_sessions(db_session) == 0
