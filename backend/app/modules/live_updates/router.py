from fastapi import APIRouter, Request

from app.core.live_updates import LiveUpdates
from app.core.openapi import UNAUTHORIZED
from app.modules.auth.dependencies import CurrentUser
from app.modules.live_updates.schemas import LiveConnection, LiveUpdatesRead

router = APIRouter(prefix="/live-updates", tags=["live-updates"])


@router.get("", response_model=LiveUpdatesRead, responses={**UNAUTHORIZED})
async def get_live_updates(user: CurrentUser, request: Request) -> LiveUpdatesRead:
    """Where to listen for "something changed". The signal itself carries no data."""
    live_updates: LiveUpdates | None = request.app.state.live_updates
    if live_updates is None:
        return LiveUpdatesRead(connection=None)
    return LiveUpdatesRead(
        connection=LiveConnection(
            project_url=live_updates.project_url,
            publishable_key=live_updates.publishable_key,
            topic=live_updates.topic_of(user.id),
        )
    )
