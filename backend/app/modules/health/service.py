import logging

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ServiceUnavailableError
from app.modules.health.repository import ping_database

logger = logging.getLogger(__name__)


async def check_health(session: AsyncSession) -> None:
    """Raise `ServiceUnavailableError` if a dependency the API needs is unreachable."""
    try:
        await ping_database(session)
    except (SQLAlchemyError, OSError) as exc:
        logger.warning("Health check failed: database unreachable (%s)", type(exc).__name__)
        raise ServiceUnavailableError("Database is unreachable") from exc
