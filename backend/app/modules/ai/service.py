"""Whether a user has AI features, and how much of today's allowance is used."""

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.models import User
from app.modules.ai import repository
from app.modules.ai.access import usage_day
from app.modules.ai.errors import AiUnavailableError
from app.modules.ai.schemas import AiStatusRead


async def get_status(
    session: AsyncSession, user: User, clock: Clock, *, is_available: bool, daily_limit: int
) -> AiStatusRead:
    return AiStatusRead(
        is_available=is_available,
        is_enabled=user.has_ai_enabled,
        used_today=await repository.used_on(session, user.id, usage_day(user, clock)),
        daily_limit=daily_limit,
    )


async def set_enabled(
    session: AsyncSession, user: User, clock: Clock, *, is_enabled: bool, is_available: bool
) -> None:
    """Turning it on records when the user agreed to send data to the provider. Turning it off
    always works, also when the server lost its key."""
    if is_enabled and not is_available:
        raise AiUnavailableError
    if is_enabled == user.has_ai_enabled:
        return
    user.ai_enabled_at = clock.now() if is_enabled else None
    await session.flush()
