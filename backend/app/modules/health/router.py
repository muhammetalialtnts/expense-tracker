from fastapi import APIRouter

from app.modules.health.schemas import HealthRead

router = APIRouter(prefix="/health", tags=["health"])


@router.get("", response_model=HealthRead)
async def get_health() -> HealthRead:
    # T-003 extends this with a database connectivity check.
    return HealthRead(status="ok")
