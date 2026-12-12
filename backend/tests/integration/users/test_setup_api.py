from datetime import timedelta
from http import HTTPStatus

from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import User
from tests.conftest import FROZEN_NOW
from tests.support.clock import FrozenClock
from tests.support.users import sign_up

SETUP_COMPLETE = "/api/v1/me/setup-complete"
AUTH_ME = "/api/v1/auth/me"


async def test_new_user_needs_setup(client: AsyncClient) -> None:
    await sign_up(client, "ada@example.com")

    response = await client.get(AUTH_ME)

    assert response.json()["needs_setup"] is True


async def test_registering_returns_needs_setup(client: AsyncClient) -> None:
    response = await client.post(
        "/api/v1/auth/register",
        json={"email": "bob@example.com", "password": "correct horse battery", "name": "Bob"},
    )

    assert response.json()["needs_setup"] is True


async def test_completing_setup_is_remembered(client: AsyncClient) -> None:
    await sign_up(client, "ada@example.com")

    response = await client.post(SETUP_COMPLETE)

    assert response.status_code == HTTPStatus.OK
    assert response.json()["needs_setup"] is False
    assert (await client.get(AUTH_ME)).json()["needs_setup"] is False


async def test_completing_setup_twice_keeps_the_first_time(
    client: AsyncClient, clock: FrozenClock, db_session: AsyncSession
) -> None:
    await sign_up(client, "ada@example.com")
    await client.post(SETUP_COMPLETE)
    clock.advance(timedelta(hours=1))

    second = await client.post(SETUP_COMPLETE)

    assert second.status_code == HTTPStatus.OK
    assert second.json()["needs_setup"] is False
    completed_at = (await db_session.execute(select(User.setup_completed_at))).scalar_one()
    assert completed_at == FROZEN_NOW


async def test_completing_setup_needs_a_signed_in_user(client: AsyncClient) -> None:
    response = await client.post(SETUP_COMPLETE)

    assert response.status_code == HTTPStatus.UNAUTHORIZED
    assert response.json()["error"]["code"] == "NOT_AUTHENTICATED"
