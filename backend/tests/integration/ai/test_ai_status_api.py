from datetime import timedelta
from http import HTTPStatus

import pytest
from fastapi import FastAPI
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AiUsage, User
from app.modules.ai.access import AiAccess
from app.modules.ai.errors import AiDisabledError, AiLimitReachedError, AiUnavailableError
from tests.support.ai import FakeAi, turn_on_ai
from tests.support.clock import FrozenClock

STATUS = "/api/v1/ai/status"
LIMIT = 2


async def make_access(
    app: FastAPI, session: AsyncSession, email: str = "ada@example.com"
) -> AiAccess:
    user = await session.scalar(select(User).where(User.email == email))
    assert user is not None
    await session.refresh(user)
    return AiAccess(
        client=app.state.ai_client,
        user=user,
        session_factory=app.state.session_factory,
        clock=app.state.clock,
        daily_limit=LIMIT,
    )


async def test_is_off_until_the_user_turns_it_on(
    ada: AsyncClient, bob: AsyncClient, ai: FakeAi
) -> None:
    before = await ada.get(STATUS)
    assert before.status_code == HTTPStatus.OK
    assert before.json() == {
        "is_available": True,
        "is_enabled": False,
        "used_today": 0,
        "daily_limit": 50,
    }

    turned_on = await ada.put(STATUS, json={"is_enabled": True})

    assert turned_on.json()["is_enabled"] is True
    assert (await ada.get(STATUS)).json()["is_enabled"] is True
    assert (await bob.get(STATUS)).json()["is_enabled"] is False


async def test_can_be_turned_off_again(ada: AsyncClient, ai: FakeAi) -> None:
    await turn_on_ai(ada)

    response = await ada.put(STATUS, json={"is_enabled": False})

    assert response.json()["is_enabled"] is False


async def test_without_a_key_it_can_only_be_turned_off(
    app: FastAPI, ada: AsyncClient, ai: FakeAi
) -> None:
    await turn_on_ai(ada)
    app.state.ai_client = None

    assert (await ada.get(STATUS)).json()["is_available"] is False
    refused = await ada.put(STATUS, json={"is_enabled": True})
    assert refused.status_code == HTTPStatus.SERVICE_UNAVAILABLE
    assert refused.json()["error"]["code"] == "AI_UNAVAILABLE"
    assert (await ada.put(STATUS, json={"is_enabled": False})).json()["is_enabled"] is False


@pytest.mark.parametrize("body", [{}, {"is_enabled": None}, {"is_enabled": True, "extra": 1}])
async def test_rejects_other_input(ada: AsyncClient, body: dict[str, object]) -> None:
    assert (await ada.put(STATUS, json=body)).status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_needs_a_signed_in_user(client: AsyncClient) -> None:
    assert (await client.get(STATUS)).status_code == HTTPStatus.UNAUTHORIZED
    response = await client.put(STATUS, json={"is_enabled": True})
    assert response.status_code == HTTPStatus.UNAUTHORIZED


async def test_access_needs_a_key_and_consent(
    app: FastAPI, ada: AsyncClient, ai: FakeAi, db_session: AsyncSession
) -> None:
    with pytest.raises(AiDisabledError):
        await (await make_access(app, db_session)).begin()

    await turn_on_ai(ada)
    assert await (await make_access(app, db_session)).begin() is ai

    app.state.ai_client = None
    with pytest.raises(AiUnavailableError):
        await (await make_access(app, db_session)).begin()


async def test_the_limit_is_per_user_and_per_day(
    app: FastAPI,
    ada: AsyncClient,
    bob: AsyncClient,
    ai: FakeAi,
    db_session: AsyncSession,
    clock: FrozenClock,
) -> None:
    await turn_on_ai(ada)
    await turn_on_ai(bob)
    access = await make_access(app, db_session)
    for _ in range(LIMIT):
        await access.begin()

    with pytest.raises(AiLimitReachedError):
        await access.begin()
    assert (await ada.get(STATUS)).json()["used_today"] == LIMIT

    await (await make_access(app, db_session, "bob@example.com")).begin()
    assert (await bob.get(STATUS)).json()["used_today"] == 1

    clock.advance(timedelta(days=1))
    await access.begin()
    assert (await ada.get(STATUS)).json()["used_today"] == 1


async def test_deleting_the_account_deletes_its_usage(
    app: FastAPI, ada: AsyncClient, ai: FakeAi, db_session: AsyncSession
) -> None:
    await turn_on_ai(ada)
    await (await make_access(app, db_session)).begin()

    await ada.request("DELETE", "/api/v1/me", json={"password": "correct horse battery"})

    assert (await db_session.scalars(select(AiUsage))).all() == []
