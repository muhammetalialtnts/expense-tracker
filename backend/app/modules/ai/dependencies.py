from typing import Annotated

from fastapi import Depends, Request

from app.core.clock import ClockDep
from app.core.config import SettingsDep
from app.modules.ai.access import AiAccess
from app.modules.ai.client import AiClient
from app.modules.auth.dependencies import CurrentUser


def get_ai_client(request: Request) -> AiClient | None:
    """`None` when the server has no key."""
    client: AiClient | None = request.app.state.ai_client
    return client


AiClientDep = Annotated[AiClient | None, Depends(get_ai_client)]


def get_ai_access(
    request: Request, client: AiClientDep, user: CurrentUser, clock: ClockDep, settings: SettingsDep
) -> AiAccess:
    return AiAccess(
        client=client,
        user=user,
        session_factory=request.app.state.session_factory,
        clock=clock,
        daily_limit=settings.ai_daily_limit,
    )


AiAccessDep = Annotated[AiAccess, Depends(get_ai_access)]
