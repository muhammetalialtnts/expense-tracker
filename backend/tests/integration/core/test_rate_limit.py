from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.errors import TooManyRequestsError
from app.core.rate_limit import RateLimiter
from app.models import RateLimitWindow

START = datetime(2026, 1, 1, tzinfo=UTC)
WINDOW = timedelta(seconds=60)

type SessionFactory = async_sessionmaker[AsyncSession]


def make_limiter(max_attempts: int, scope: str = "auth") -> RateLimiter:
    return RateLimiter(scope, max_attempts=max_attempts, window=WINDOW)


async def test_allows_up_to_the_limit_then_rejects(db_session_factory: SessionFactory) -> None:
    limiter = make_limiter(3)
    for second in range(3):
        await limiter.hit(db_session_factory, "ip", START + timedelta(seconds=second))

    with pytest.raises(TooManyRequestsError) as exc_info:
        await limiter.hit(db_session_factory, "ip", START + timedelta(seconds=10))

    assert exc_info.value.headers == {"Retry-After": "50"}


async def test_rejected_attempts_do_not_extend_the_block(
    db_session_factory: SessionFactory,
) -> None:
    limiter = make_limiter(1)
    await limiter.hit(db_session_factory, "ip", START)
    with pytest.raises(TooManyRequestsError):
        await limiter.hit(db_session_factory, "ip", START + timedelta(seconds=59))

    await limiter.hit(db_session_factory, "ip", START + WINDOW)


async def test_two_copies_of_the_api_share_the_count(db_session_factory: SessionFactory) -> None:
    await make_limiter(1).hit(db_session_factory, "ip", START)

    with pytest.raises(TooManyRequestsError):
        await make_limiter(1).hit(db_session_factory, "ip", START)


async def test_people_and_scopes_are_counted_apart(db_session_factory: SessionFactory) -> None:
    await make_limiter(1).hit(db_session_factory, "a", START)

    await make_limiter(1).hit(db_session_factory, "b", START)
    await make_limiter(1, scope="invite").hit(db_session_factory, "a", START)


async def test_ended_windows_are_deleted_and_no_address_is_stored(
    db_session_factory: SessionFactory, db_session: AsyncSession
) -> None:
    limiter = make_limiter(1)
    await limiter.hit(db_session_factory, "203.0.113.1", START)
    await limiter.hit(db_session_factory, "203.0.113.2", START + WINDOW)

    assert await db_session.scalar(select(func.count()).select_from(RateLimitWindow)) == 1
    key_hash = await db_session.scalar(select(RateLimitWindow.key_hash))
    assert key_hash is not None
    assert "203.0.113" not in key_hash


def test_rejects_non_positive_limit() -> None:
    with pytest.raises(ValueError, match="at least 1"):
        make_limiter(0)
