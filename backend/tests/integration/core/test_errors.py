import pytest
from fastapi import APIRouter, FastAPI
from httpx import AsyncClient

from app.core.errors import ConflictError, NotFoundError

router = APIRouter(prefix="/_test")


@router.get("/not-found")
async def raise_not_found() -> None:
    raise NotFoundError("Account not found")


@router.get("/conflict")
async def raise_conflict() -> None:
    raise ConflictError("Email already registered")


@router.get("/crash")
async def raise_unexpected() -> None:
    raise RuntimeError("boom")


@router.get("/items/{item_id}")
async def get_item(item_id: int) -> dict[str, int]:
    return {"item_id": item_id}


@pytest.fixture(autouse=True)
def _include_test_routes(app: FastAPI) -> None:
    app.include_router(router)


@pytest.mark.parametrize(
    ("path", "status_code", "code", "message"),
    [
        ("/_test/not-found", 404, "NOT_FOUND", "Account not found"),
        ("/_test/conflict", 409, "CONFLICT", "Email already registered"),
    ],
)
async def test_app_errors_use_standard_shape(
    client: AsyncClient, path: str, status_code: int, code: str, message: str
) -> None:
    response = await client.get(path)

    assert response.status_code == status_code
    assert response.json() == {"error": {"code": code, "message": message, "details": None}}


async def test_unknown_route_returns_standard_404(client: AsyncClient) -> None:
    response = await client.get("/api/v1/does-not-exist")

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "NOT_FOUND"


async def test_wrong_method_returns_standard_405(client: AsyncClient) -> None:
    response = await client.post("/api/v1/health")

    assert response.status_code == 405
    assert response.json()["error"]["code"] == "METHOD_NOT_ALLOWED"


async def test_validation_error_lists_invalid_fields(client: AsyncClient) -> None:
    response = await client.get("/_test/items/not-a-number")

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "VALIDATION_ERROR"
    assert error["details"][0]["field"] == "path.item_id"


async def test_unexpected_error_hides_internals(client: AsyncClient) -> None:
    response = await client.get("/_test/crash")

    assert response.status_code == 500
    assert response.json() == {
        "error": {
            "code": "INTERNAL_ERROR",
            "message": "An unexpected error occurred",
            "details": None,
        }
    }
