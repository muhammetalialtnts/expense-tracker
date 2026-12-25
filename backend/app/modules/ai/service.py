"""Whether a user has AI features, and how much of today's allowance is used."""

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.models import User
from app.modules.ai import repository
from app.modules.ai.access import usage_day
from app.modules.ai.errors import AiUnavailableError
from app.modules.ai.schemas import AiStatusRead
from app.modules.assistant.summary_repository import delete_summaries
from app.modules.email_settings.repository import stop_ai_explanations
from app.modules.entry_suggestions.repository import delete_readings
from app.modules.semantic_search.repository import delete_documents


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
    always works, also when the server lost its key, and deletes what the AI wrote or stored."""
    if is_enabled and not is_available:
        raise AiUnavailableError
    if is_enabled == user.has_ai_enabled:
        return
    user.ai_enabled_at = clock.now() if is_enabled else None
    if not is_enabled:
        await _forget_ai_data(session, user)
    await session.flush()


async def _forget_ai_data(session: AsyncSession, user: User) -> None:
    """Every feature that stores something made by the AI deletes it here. What asks the AI by
    itself stops too, and stays off when the AI features are turned on again."""
    await delete_summaries(session, user.id)
    await delete_readings(session, user.id)
    await delete_documents(session, user.id)
    await stop_ai_explanations(session, user.id)
