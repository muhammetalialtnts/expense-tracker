import uuid
from http import HTTPStatus
from typing import Any

import pytest
from fastapi import FastAPI
from httpx import AsyncClient, Response
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.security import verify_password
from app.models import User, UserSession
from tests.conftest import make_client

PASSWORD = "correct horse battery"
NEW_PASSWORD = "tr0ub4dor & 3 more"
ADA = {"email": "ada@example.com", "password": PASSWORD, "name": "Ada"}
BOB = {"email": "bob@example.com", "password": PASSWORD, "name": "Bob"}
ME = "/api/v1/me"


async def _register(client: AsyncClient, account: dict[str, str] = ADA) -> uuid.UUID:
    response = await client.post("/api/v1/auth/register", json=account)
    assert response.status_code == HTTPStatus.CREATED
    return uuid.UUID(response.json()["id"])


async def _login(client: AsyncClient, account: dict[str, str] = ADA) -> Response:
    return await client.post(
        "/api/v1/auth/login", json={"email": account["email"], "password": account["password"]}
    )


async def _delete_me(client: AsyncClient, password: str = PASSWORD) -> Response:
    return await client.request("DELETE", ME, json={"password": password})


async def _user(db_session: AsyncSession, user_id: uuid.UUID) -> User | None:
    db_session.expire_all()
    return await db_session.get(User, user_id)


async def _count_sessions(db_session: AsyncSession, user_id: uuid.UUID) -> int:
    statement = select(func.count()).select_from(UserSession).where(UserSession.user_id == user_id)
    return (await db_session.execute(statement)).scalar_one()


# --- PATCH /me -----------------------------------------------------------------------------------


async def test_update_all_profile_fields(client: AsyncClient, db_session: AsyncSession) -> None:
    user_id = await _register(client)

    response = await client.patch(
        ME, json={"name": "  Ada L.  ", "default_currency": "try", "timezone": "Europe/Istanbul"}
    )

    assert response.status_code == HTTPStatus.OK
    body = response.json()
    assert (body["name"], body["default_currency"], body["timezone"]) == (
        "Ada L.",
        "TRY",
        "Europe/Istanbul",
    )
    stored = await _user(db_session, user_id)
    assert stored is not None
    assert (stored.name, stored.default_currency, stored.timezone) == (
        "Ada L.",
        "TRY",
        "Europe/Istanbul",
    )
    assert (await client.get("/api/v1/auth/me")).json() == body


async def test_update_changes_only_the_fields_sent(client: AsyncClient) -> None:
    await _register(client)

    response = await client.patch(ME, json={"timezone": "America/New_York"})

    assert response.status_code == HTTPStatus.OK
    body = response.json()
    assert (body["name"], body["default_currency"], body["timezone"]) == (
        "Ada",
        "USD",
        "America/New_York",
    )


async def test_empty_update_changes_nothing(client: AsyncClient) -> None:
    before = (await client.post("/api/v1/auth/register", json=ADA)).json()

    response = await client.patch(ME, json={})

    assert response.status_code == HTTPStatus.OK
    assert response.json() == before


@pytest.mark.parametrize(
    "payload",
    [
        {"name": "   "},
        {"name": "x" * 101},
        {"name": None},
        {"default_currency": "XYZ"},
        {"default_currency": "US"},
        {"default_currency": None},
        {"timezone": "Mars/Olympus_Mons"},
        {"timezone": "europe/istanbul"},
        {"timezone": None},
        {"email": "new@example.com"},
    ],
    ids=[
        "blank-name",
        "long-name",
        "null-name",
        "unknown-currency",
        "short-currency",
        "null-currency",
        "unknown-timezone",
        "wrong-case-timezone",
        "null-timezone",
        "email-not-editable",
    ],
)
async def test_update_validation_errors(client: AsyncClient, payload: dict[str, Any]) -> None:
    await _register(client)

    response = await client.patch(ME, json=payload)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    me = (await client.get("/api/v1/auth/me")).json()
    assert (me["name"], me["default_currency"], me["timezone"]) == ("Ada", "USD", "UTC")


async def test_update_only_affects_the_signed_in_user(
    client: AsyncClient, app: FastAPI, db_session: AsyncSession
) -> None:
    await _register(client)
    async with await make_client(app) as bob_client:
        bob_id = await _register(bob_client, BOB)

    await client.patch(ME, json={"name": "Ada L.", "default_currency": "EUR"})

    bob = await _user(db_session, bob_id)
    assert bob is not None
    assert (bob.name, bob.default_currency) == ("Bob", "USD")


# --- POST /me/password ---------------------------------------------------------------------------


async def test_change_password(client: AsyncClient, db_session: AsyncSession) -> None:
    user_id = await _register(client)

    response = await client.post(
        f"{ME}/password", json={"current_password": PASSWORD, "new_password": NEW_PASSWORD}
    )

    assert response.status_code == HTTPStatus.NO_CONTENT
    stored = await _user(db_session, user_id)
    assert stored is not None
    assert verify_password(stored.password_hash, NEW_PASSWORD)
    # The session that made the change stays signed in.
    assert (await client.get("/api/v1/auth/me")).status_code == HTTPStatus.OK

    client.cookies.clear()
    assert (await _login(client)).status_code == HTTPStatus.UNAUTHORIZED
    assert (await _login(client, {**ADA, "password": NEW_PASSWORD})).status_code == HTTPStatus.OK


async def test_change_password_signs_out_only_other_sessions(
    client: AsyncClient, app: FastAPI, db_session: AsyncSession
) -> None:
    user_id = await _register(client)
    async with (
        await make_client(app) as other_device,
        await make_client(app) as bob_client,
    ):
        assert (await _login(other_device)).status_code == HTTPStatus.OK
        bob_id = await _register(bob_client, BOB)

        await client.post(
            f"{ME}/password", json={"current_password": PASSWORD, "new_password": NEW_PASSWORD}
        )

        assert (await client.get("/api/v1/auth/me")).status_code == HTTPStatus.OK
        assert (await other_device.get("/api/v1/auth/me")).status_code == HTTPStatus.UNAUTHORIZED
        assert (await bob_client.get("/api/v1/auth/me")).status_code == HTTPStatus.OK
    assert await _count_sessions(db_session, user_id) == 1
    assert await _count_sessions(db_session, bob_id) == 1


async def test_change_password_with_wrong_current_password(
    client: AsyncClient, app: FastAPI, db_session: AsyncSession
) -> None:
    user_id = await _register(client)
    async with await make_client(app) as other_device:
        await _login(other_device)

        response = await client.post(
            f"{ME}/password", json={"current_password": "wrong", "new_password": NEW_PASSWORD}
        )

        assert response.status_code == HTTPStatus.BAD_REQUEST
        assert response.json()["error"]["code"] == "INVALID_PASSWORD"
        assert (await other_device.get("/api/v1/auth/me")).status_code == HTTPStatus.OK
    stored = await _user(db_session, user_id)
    assert stored is not None
    assert verify_password(stored.password_hash, PASSWORD)


@pytest.mark.parametrize(
    "payload",
    [
        {"current_password": PASSWORD, "new_password": "short"},
        {"current_password": PASSWORD, "new_password": "x" * 129},
        {"current_password": "", "new_password": NEW_PASSWORD},
        {"new_password": NEW_PASSWORD},
    ],
    ids=["short-new", "long-new", "empty-current", "missing-current"],
)
async def test_change_password_validation_errors(
    client: AsyncClient, payload: dict[str, str]
) -> None:
    await _register(client)

    response = await client.post(f"{ME}/password", json=payload)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


async def test_change_password_is_rate_limited(client: AsyncClient, settings: Settings) -> None:
    await _register(client)  # counts as one attempt
    wrong = {"current_password": "wrong", "new_password": NEW_PASSWORD}
    for _ in range(settings.auth_rate_limit_attempts - 1):
        response = await client.post(f"{ME}/password", json=wrong)
        assert response.status_code == HTTPStatus.BAD_REQUEST

    limited = await client.post(f"{ME}/password", json=wrong)

    assert limited.status_code == HTTPStatus.TOO_MANY_REQUESTS


# --- DELETE /me ----------------------------------------------------------------------------------


async def test_delete_account_removes_all_user_data(
    client: AsyncClient, app: FastAPI, settings: Settings, db_session: AsyncSession
) -> None:
    user_id = await _register(client)
    async with await make_client(app) as other_device:
        await _login(other_device)
        assert await _count_sessions(db_session, user_id) == 2

        response = await _delete_me(client)

        assert response.status_code == HTTPStatus.NO_CONTENT
        assert any(
            value.startswith(f"{settings.session_cookie_name}=") and "max-age=0" in value.lower()
            for value in response.headers.get_list("set-cookie")
        )
        assert (await other_device.get("/api/v1/auth/me")).status_code == HTTPStatus.UNAUTHORIZED
    assert await _user(db_session, user_id) is None
    assert await _count_sessions(db_session, user_id) == 0
    assert (await client.get("/api/v1/auth/me")).status_code == HTTPStatus.UNAUTHORIZED
    assert (await _login(client)).status_code == HTTPStatus.UNAUTHORIZED


async def test_delete_account_leaves_other_users_alone(
    client: AsyncClient, app: FastAPI, db_session: AsyncSession
) -> None:
    await _register(client)
    async with await make_client(app) as bob_client:
        bob_id = await _register(bob_client, BOB)

        await _delete_me(client)

        assert (await bob_client.get("/api/v1/auth/me")).status_code == HTTPStatus.OK
    assert await _user(db_session, bob_id) is not None
    assert await _count_sessions(db_session, bob_id) == 1


async def test_delete_account_with_wrong_password(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    user_id = await _register(client)

    response = await _delete_me(client, password="wrong")

    assert response.status_code == HTTPStatus.BAD_REQUEST
    assert response.json()["error"]["code"] == "INVALID_PASSWORD"
    assert await _user(db_session, user_id) is not None
    assert (await client.get("/api/v1/auth/me")).status_code == HTTPStatus.OK


async def test_delete_account_requires_password(client: AsyncClient) -> None:
    await _register(client)

    response = await client.request("DELETE", ME, json={})

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


# --- unauthenticated -----------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("method", "path", "payload"),
    [
        ("PATCH", ME, {"name": "Mallory"}),
        ("POST", f"{ME}/password", {"current_password": PASSWORD, "new_password": NEW_PASSWORD}),
        ("DELETE", ME, {"password": PASSWORD}),
    ],
    ids=["update", "change-password", "delete"],
)
async def test_me_endpoints_require_a_session(
    client: AsyncClient, method: str, path: str, payload: dict[str, str]
) -> None:
    response = await client.request(method, path, json=payload)

    assert response.status_code == HTTPStatus.UNAUTHORIZED
    assert response.json()["error"]["code"] == "NOT_AUTHENTICATED"
