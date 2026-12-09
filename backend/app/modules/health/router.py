from fastapi import APIRouter

from app.core.db import DbSession
from app.core.errors import ErrorResponse
from app.modules.health.schemas import HealthRead
from app.modules.health.service import check_health

router = APIRouter(prefix="/health", tags=["health"])


@router.get(
    "",
    response_model=HealthRead,
    responses={503: {"model": ErrorResponse, "description": "Database unreachable"}},
)
async def get_health(session: DbSession) -> HealthRead:
    await check_health(session)
    return HealthRead(status="ok", database="ok")
