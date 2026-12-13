from datetime import timedelta
from http import HTTPStatus

import pytest
from fastapi import FastAPI
from httpx import AsyncClient, Response
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.security import hash_session_token
from app.models import User, UserSession
from tests.conftest import make_client
from tests.support.clock import FrozenClock

PASSWORD = "correct horse battery"
REGISTER = {"email": "Ada@Example.com", "password": PASSWORD, "name": "  Ada  "}
LOGIN = {"email": "ada@example.com", "password": PASSWORD}


async def _register(client: AsyncClient, **overrides: str) -> Response:
    return await client.post("/api/v1/auth/register", json={**REGISTER, **overrides})


def _session_cookie(response: Response, settings: Settings) -> str:
    header = next(
        value
        for value in response.headers.get_list("set-cookie")
        if value.startswith(f"{settings.session_cookie_name}=")
    )
    return header.lower()


async def _count_sessions(db_session: AsyncSession) -> int:
    return (await db_session.execute(select(func.count()).select_from(UserSession))).scalar_one()


# --- register ------------------------------------------------------------------------------------


async def _category_names(client: AsyncClient) -> set[str]:
    response = await client.get("/api/v1/categories", params={"page_size": 100})
    return {category["name"] for category in response.json()["data"]}


async def test_register_creates_english_categories_by_default(client: AsyncClient) -> None:
    await _register(client)

    names = await _category_names(client)
    assert {"Food", "Subscriptions", "Music", "Streaming", "Salary"} <= names
    assert "Yemek" not in names


async def test_register_creates_turkish_categories_when_asked(client: AsyncClient) -> None:
    response = await _register(client, language="tr")

    assert response.status_code == HTTPStatus.CREATED
    names = await _category_names(client)
    assert {"Yemek", "Abonelikler", "Müzik", "Dizi ve film", "Maaş", "Diğer"} <= names
    assert not {"Food", "Subscriptions", "Music"} & names


async def test_register_creates_the_same_number_of_categories_in_both_languages(
    app: FastAPI,
) -> None:
    async with await make_client(app) as english, await make_client(app) as turkish:
        await _register(english, language="en")
        await _register(turkish, email="eda@example.com", language="tr")

        assert len(await _category_names(english)) == len(await _category_names(turkish))


async def test_register_rejects_an_unknown_language(client: AsyncClient) -> None:
    response = await _register(client, language="de")

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_register_creates_user_and_signs_in(
    client: AsyncClient, settings: Settings, db_session: AsyncSession
) -> None:
    response = await _register(client)

    assert response.status_code == HTTPStatus.CREATED
    body = response.json()
    assert body["email"] == "ada@example.com"
    assert body["name"] == "Ada"
    assert body["default_currency"] == "USD"
    assert "password_hash" not in body

    cookie = _session_cookie(response, settings)
    assert "httponly" in cookie
    assert "samesite=lax" in cookie
    assert "secure" not in cookie  # only in production
    assert f"max-age={int(settings.session_ttl.total_seconds())}" in cookie

    me = await client.get("/api/v1/auth/me")
    assert me.status_code == HTTPStatus.OK
    assert me.json()["id"] == body["id"]


async def test_register_stores_argon2_hash_and_only_token_hash(
    client: AsyncClient, settings: Settings, db_session: AsyncSession
) -> None:
    response = await _register(client)
    token = response.cookies[settings.session_cookie_name]

    user = (await db_session.execute(select(User))).scalar_one()
    stored = (await db_session.execute(select(UserSession))).scalar_one()
    assert user.password_hash.startswith("$argon2id$")
    assert PASSWORD not in user.password_hash
    assert stored.token_hash == hash_session_token(token)
    assert stored.token_hash != token


async def test_register_duplicate_email_is_409(client: AsyncClient) -> None:
    await _register(client)
    client.cookies.clear()

    response = await _register(client, email="ADA@example.com")

    assert response.status_code == HTTPStatus.CONFLICT
    assert response.json()["error"]["code"] == "EMAIL_ALREADY_REGISTERED"


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("email", "not-an-email"),
        ("password", "short"),
        ("password", "x" * 129),
        ("name", "   "),
    ],
)
async def test_register_validation_errors(client: AsyncClient, field: str, value: str) -> None:
    response = await _register(client, **{field: value})

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


# --- login ---------------------------------------------------------------------------------------


async def test_login_with_correct_password(
    client: AsyncClient, settings: Settings, db_session: AsyncSession
) -> None:
    await _register(client)
    client.cookies.clear()

    response = await client.post("/api/v1/auth/login", json={**LOGIN, "email": " ADA@example.com "})

    assert response.status_code == HTTPStatus.OK
    assert response.json()["email"] == "ada@example.com"
    assert "httponly" in _session_cookie(response, settings)
    assert (await client.get("/api/v1/auth/me")).status_code == HTTPStatus.OK
    assert await _count_sessions(db_session) == 2  # one from register, one from login


@pytest.mark.parametrize(
    "credentials",
    [
        {"email": "ada@example.com", "password": "wrong password"},
        {"email": "nobody@example.com", "password": PASSWORD},
    ],
    ids=["wrong-password", "unknown-email"],
)
async def test_bad_credentials_get_the_same_generic_error(
    client: AsyncClient, settings: Settings, credentials: dict[str, str]
) -> None:
    await _register(client)
    client.cookies.clear()

    response = await client.post("/api/v1/auth/login", json=credentials)

    assert response.status_code == HTTPStatus.UNAUTHORIZED
    assert response.json()["error"] == {
        "code": "INVALID_CREDENTIALS",
        "message": "Invalid email or password",
        "details": None,
    }
    assert settings.session_cookie_name not in response.cookies


# --- me / sessions -------------------------------------------------------------------------------


async def test_me_without_cookie_is_401(client: AsyncClient) -> None:
    response = await client.get("/api/v1/auth/me")

    assert response.status_code == HTTPStatus.UNAUTHORIZED
    assert response.json()["error"]["code"] == "NOT_AUTHENTICATED"


async def test_me_with_unknown_token_is_401(client: AsyncClient, settings: Settings) -> None:
    client.cookies.set(settings.session_cookie_name, "made-up-token")

    response = await client.get("/api/v1/auth/me")

    assert response.status_code == HTTPStatus.UNAUTHORIZED


async def test_expired_session_is_401(
    client: AsyncClient, settings: Settings, clock: FrozenClock
) -> None:
    await _register(client)

    clock.advance(settings.session_ttl)

    assert (await client.get("/api/v1/auth/me")).status_code == HTTPStatus.UNAUTHORIZED


async def test_session_is_not_renewed_in_its_first_half(
    client: AsyncClient, settings: Settings, clock: FrozenClock
) -> None:
    await _register(client)
    clock.advance(settings.session_ttl / 2 - timedelta(minutes=1))

    response = await client.get("/api/v1/auth/me")

    assert response.status_code == HTTPStatus.OK
    assert "set-cookie" not in response.headers


async def test_session_slides_when_used_in_its_second_half(
    client: AsyncClient, settings: Settings, clock: FrozenClock, db_session: AsyncSession
) -> None:
    await _register(client)
    clock.advance(settings.session_ttl - timedelta(days=1))

    renewed = await client.get("/api/v1/auth/me")

    assert renewed.status_code == HTTPStatus.OK
    assert f"max-age={int(settings.session_ttl.total_seconds())}" in _session_cookie(
        renewed, settings
    )
    stored = (await db_session.execute(select(UserSession))).scalar_one()
    assert stored.expires_at == clock.now() + settings.session_ttl

    # Past the original expiry, the renewed session still works.
    clock.advance(timedelta(days=2))
    assert (await client.get("/api/v1/auth/me")).status_code == HTTPStatus.OK


# --- logout --------------------------------------------------------------------------------------


async def test_logout_ends_the_session(
    client: AsyncClient, settings: Settings, db_session: AsyncSession
) -> None:
    register = await _register(client)
    token = register.cookies[settings.session_cookie_name]

    response = await client.post("/api/v1/auth/logout")

    assert response.status_code == HTTPStatus.NO_CONTENT
    assert "max-age=0" in _session_cookie(response, settings)
    assert await _count_sessions(db_session) == 0

    # Even if a client kept the old cookie, it no longer works.
    client.cookies.set(settings.session_cookie_name, token)
    assert (await client.get("/api/v1/auth/me")).status_code == HTTPStatus.UNAUTHORIZED


async def test_logout_only_ends_the_current_session(
    client: AsyncClient, app: FastAPI, db_session: AsyncSession
) -> None:
    await _register(client)
    async with await make_client(app) as other_device:
        await other_device.post("/api/v1/auth/login", json=LOGIN)

        await client.post("/api/v1/auth/logout")

        assert (await other_device.get("/api/v1/auth/me")).status_code == HTTPStatus.OK
    assert await _count_sessions(db_session) == 1


async def test_logout_without_session_is_still_204(client: AsyncClient) -> None:
    response = await client.post("/api/v1/auth/logout")

    assert response.status_code == HTTPStatus.NO_CONTENT


# --- rate limiting -------------------------------------------------------------------------------


async def test_login_is_rate_limited_per_client(
    client: AsyncClient, settings: Settings, clock: FrozenClock
) -> None:
    bad = {"email": "nobody@example.com", "password": "wrong"}
    for _ in range(settings.auth_rate_limit_attempts):
        assert (await client.post("/api/v1/auth/login", json=bad)).status_code == 401

    limited = await client.post("/api/v1/auth/login", json=bad)

    assert limited.status_code == HTTPStatus.TOO_MANY_REQUESTS
    assert limited.json()["error"]["code"] == "RATE_LIMITED"
    assert limited.headers["retry-after"] == str(settings.auth_rate_limit_window_seconds)

    clock.advance(settings.auth_rate_limit_window)
    assert (await client.post("/api/v1/auth/login", json=bad)).status_code == 401


async def test_register_shares_the_auth_rate_limit(client: AsyncClient, settings: Settings) -> None:
    bad = {"email": "nobody@example.com", "password": "wrong"}
    for _ in range(settings.auth_rate_limit_attempts):
        await client.post("/api/v1/auth/login", json=bad)

    response = await _register(client)

    assert response.status_code == HTTPStatus.TOO_MANY_REQUESTS


# --- behind a proxy ------------------------------------------------------------------------------


async def _attempts_from(client: AsyncClient, ip: str, count: int) -> list[int]:
    return [
        (await client.post("/api/v1/auth/login", json=LOGIN, headers={"X-Real-IP": ip})).status_code
        for _ in range(count)
    ]


async def test_behind_a_proxy_each_visitor_has_their_own_limit(
    app: FastAPI, client: AsyncClient, settings: Settings
) -> None:
    app.state.settings = settings.model_copy(update={"client_ip_header": "X-Real-IP"})
    limit = settings.auth_rate_limit_attempts

    first = await _attempts_from(client, "203.0.113.1", limit + 1)
    second = await _attempts_from(client, "203.0.113.2", 1)

    assert first[-1] == HTTPStatus.TOO_MANY_REQUESTS
    assert second == [HTTPStatus.UNAUTHORIZED]


async def test_without_a_proxy_visitors_cannot_choose_their_address(
    client: AsyncClient, settings: Settings
) -> None:
    for number in range(settings.auth_rate_limit_attempts):
        await _attempts_from(client, f"203.0.113.{number}", 1)

    assert await _attempts_from(client, "203.0.113.200", 1) == [HTTPStatus.TOO_MANY_REQUESTS]
