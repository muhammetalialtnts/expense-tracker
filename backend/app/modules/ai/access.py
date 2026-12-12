"""The one gate to the AI provider: no key, no consent or no allowance left means no request."""

from datetime import date

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.clock import Clock
from app.domain.dates import parse_timezone, today_in
from app.models import User
from app.modules.ai import repository
from app.modules.ai.client import AiClient
from app.modules.ai.errors import AiDisabledError, AiLimitReachedError, AiUnavailableError


def usage_day(user: User, clock: Clock) -> date:
    return today_in(parse_timezone(user.timezone), clock.now())


class AiAccess:
    """AI for one user in one request. Features get their client from `begin`, nowhere else."""

    def __init__(
        self,
        *,
        client: AiClient | None,
        user: User,
        session_factory: async_sessionmaker[AsyncSession],
        clock: Clock,
        daily_limit: int,
    ) -> None:
        self._client = client
        self._user = user
        self._session_factory = session_factory
        self._clock = clock
        self._daily_limit = daily_limit

    async def begin(self) -> AiClient:
        """Count one use and hand out the client. Call it once per thing the user asked for,
        however many requests that takes, and after validating their input.

        The use is counted in a transaction of its own: a request that fails later was still
        sent, and paid for."""
        if self._client is None:
            raise AiUnavailableError
        if not self._user.has_ai_enabled:
            raise AiDisabledError
        day = usage_day(self._user, self._clock)
        async with self._session_factory() as session, session.begin():
            is_counted = await repository.count_use(
                session, self._user.id, day, limit=self._daily_limit
            )
        if not is_counted:
            raise AiLimitReachedError
        return self._client
