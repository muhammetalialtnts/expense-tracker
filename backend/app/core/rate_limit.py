"""Rate limiter that counts in the database, so every copy of the API shares the same numbers.

The first attempt opens a window; once it holds the allowed number, more are refused until it ends.
"""

import hashlib
import math
from datetime import datetime, timedelta

from sqlalchemy import case, delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.errors import TooManyRequestsError
from app.models import RateLimitWindow


class RateLimiter:
    """`scope` keeps limiters apart that count the same people."""

    def __init__(self, scope: str, *, max_attempts: int, window: timedelta) -> None:
        if max_attempts < 1:
            raise ValueError("max_attempts must be at least 1")
        self._scope = scope
        self._max_attempts = max_attempts
        self._window = window

    async def hit(
        self, session_factory: async_sessionmaker[AsyncSession], key: str, now: datetime
    ) -> None:
        """Record an attempt for `key`, or raise TooManyRequestsError if over the limit.

        Uses a transaction of its own: a failed sign-in rolls the request's one back, and the
        attempt has to count all the same."""
        key_hash = hashlib.sha256(f"{self._scope}:{key}".encode()).hexdigest()
        async with session_factory() as session, session.begin():
            attempts, started_at = await self._count(session, key_hash, now)
            if attempts == 1:
                await self._delete_ended_windows(session, now)
        if attempts > self._max_attempts:
            seconds = max(1, math.ceil((started_at + self._window - now).total_seconds()))
            raise TooManyRequestsError(
                "Too many attempts, please try again later",
                headers={"Retry-After": str(seconds)},
            )

    async def _count(
        self, session: AsyncSession, key_hash: str, now: datetime
    ) -> tuple[int, datetime]:
        """One statement, so attempts at the same moment are all counted."""
        has_ended = RateLimitWindow.started_at <= now - self._window
        row = await session.execute(
            insert(RateLimitWindow)
            .values(key_hash=key_hash, attempts=1, started_at=now)
            .on_conflict_do_update(
                index_elements=[RateLimitWindow.key_hash],
                set_={
                    "attempts": case((has_ended, 1), else_=RateLimitWindow.attempts + 1),
                    "started_at": case((has_ended, now), else_=RateLimitWindow.started_at),
                },
            )
            .returning(RateLimitWindow.attempts, RateLimitWindow.started_at)
        )
        attempts, started_at = row.one()
        return attempts, started_at

    async def _delete_ended_windows(self, session: AsyncSession, now: datetime) -> None:
        # Rows another request is working on are skipped, so two clean-ups never wait on each other.
        ended = (
            select(RateLimitWindow.key_hash)
            .where(RateLimitWindow.started_at <= now - self._window)
            .with_for_update(skip_locked=True)
        )
        await session.execute(
            delete(RateLimitWindow)
            .where(RateLimitWindow.key_hash.in_(ended))
            .execution_options(synchronize_session=False)
        )
