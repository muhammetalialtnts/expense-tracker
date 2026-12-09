from httpx import AsyncClient

from app.core.config import Settings
from app.main import create_app
from tests.conftest import make_client

UNREACHABLE_DATABASE_URL = "postgresql+asyncpg://nobody:nothing@127.0.0.1:1/nowhere"


async def test_health_reports_ok_when_database_is_reachable(client: AsyncClient) -> None:
    response = await client.get("/api/v1/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}


async def test_health_reports_503_when_database_is_unreachable(settings: Settings) -> None:
    broken = settings.model_copy(update={"database_url": UNREACHABLE_DATABASE_URL})
    app = create_app(broken)

    async with await make_client(app) as client:
        response = await client.get("/api/v1/health")
    await app.state.engine.dispose()

    assert response.status_code == 503
    assert response.json()["error"] == {
        "code": "SERVICE_UNAVAILABLE",
        "message": "Database is unreachable",
        "details": None,
    }


async def test_cors_allows_frontend_origin(client: AsyncClient) -> None:
    response = await client.get("/api/v1/health", headers={"Origin": "http://localhost:5173"})

    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert response.headers["access-control-allow-credentials"] == "true"


async def test_cors_rejects_unknown_origin(client: AsyncClient) -> None:
    response = await client.get("/api/v1/health", headers={"Origin": "http://evil.example"})

    assert "access-control-allow-origin" not in response.headers
