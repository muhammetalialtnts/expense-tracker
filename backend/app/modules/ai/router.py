"""`/ai`: the AI features' switch. The features themselves have their own routers."""

from fastapi import APIRouter

from app.core.clock import ClockDep
from app.core.config import SettingsDep
from app.core.db import DbSession
from app.core.openapi import SERVICE_UNAVAILABLE, UNAUTHORIZED
from app.modules.ai import service
from app.modules.ai.dependencies import AiClientDep
from app.modules.ai.schemas import AiStatusRead, AiStatusUpdate
from app.modules.auth.dependencies import CurrentUser

router = APIRouter(prefix="/ai", tags=["ai"])


@router.get("/status", response_model=AiStatusRead, responses={**UNAUTHORIZED})
async def get_ai_status(
    user: CurrentUser,
    session: DbSession,
    clock: ClockDep,
    settings: SettingsDep,
    client: AiClientDep,
) -> AiStatusRead:
    return await service.get_status(
        session,
        user,
        clock,
        is_available=client is not None,
        daily_limit=settings.ai_daily_limit,
    )


@router.put(
    "/status", response_model=AiStatusRead, responses={**UNAUTHORIZED, **SERVICE_UNAVAILABLE}
)
async def set_ai_status(
    data: AiStatusUpdate,
    user: CurrentUser,
    session: DbSession,
    clock: ClockDep,
    settings: SettingsDep,
    client: AiClientDep,
) -> AiStatusRead:
    """Turns AI features on or off for the user. On means they agree that what a feature needs is
    sent to the provider (Google Gemini)."""
    is_available = client is not None
    await service.set_enabled(
        session, user, clock, is_enabled=data.is_enabled, is_available=is_available
    )
    return await service.get_status(
        session, user, clock, is_available=is_available, daily_limit=settings.ai_daily_limit
    )
