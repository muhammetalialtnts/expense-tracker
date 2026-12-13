"""Who hears that something changed, and when."""

import uuid
from typing import Any

import pytest
from fastapi import FastAPI
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.live_updates import LiveUpdates
from app.jobs.recurring import run_recurring_job
from tests.integration.households.conftest import (
    ACCOUNTS,
    HOUSEHOLDS,
    Home,
    equal_split,
    get_json,
    join,
    new_expense,
    own_account,
    put_split,
    settle,
)
from tests.support.clock import FrozenClock

LIVE_UPDATES = "/api/v1/live-updates"


class RecordingLiveUpdates(LiveUpdates):
    def __init__(self) -> None:
        super().__init__(
            project_url="https://project.example.com",
            secret_key="not-a-real-key",
            publishable_key="publishable",
        )
        self.sent: list[tuple[set[uuid.UUID], str | None]] = []

    async def publish(self, user_ids: Any, *, source: str | None = None) -> None:
        self.sent.append((set(user_ids), source))


@pytest.fixture
def live(app: FastAPI) -> RecordingLiveUpdates:
    app.state.live_updates = RecordingLiveUpdates()
    recorder: RecordingLiveUpdates = app.state.live_updates
    return recorder


async def _user_id(client: AsyncClient) -> uuid.UUID:
    return uuid.UUID((await get_json(client, "/api/v1/auth/me"))["id"])


async def test_is_off_without_the_settings(ada: AsyncClient) -> None:
    assert await get_json(ada, LIVE_UPDATES) == {"connection": None}


async def test_everyone_gets_their_own_topic(
    live: RecordingLiveUpdates, ada: AsyncClient, bob: AsyncClient
) -> None:
    for_ada = (await get_json(ada, LIVE_UPDATES))["connection"]
    for_bob = (await get_json(bob, LIVE_UPDATES))["connection"]

    assert for_ada["topic"] == live.topic_of(await _user_id(ada))
    assert for_ada["topic"] != for_bob["topic"]
    assert "not-a-real-key" not in str(for_ada)


async def test_needs_a_signed_in_user(app: FastAPI) -> None:
    from tests.conftest import make_client

    async with await make_client(app) as nobody:
        assert (await nobody.get(LIVE_UPDATES)).status_code == 401


async def test_a_change_signals_only_its_own_user_and_names_the_tab(
    live: RecordingLiveUpdates, ada: AsyncClient, bob: AsyncClient
) -> None:
    await own_account(ada)
    live.sent.clear()
    tab = str(uuid.uuid4())

    account = {"name": "Cash", "type": "cash", "currency": "USD"}
    await ada.post(ACCOUNTS, json=account, headers={"X-Client-Id": tab})
    await ada.post(
        ACCOUNTS, json={**account, "name": "Bank"}, headers={"X-Client-Id": "<b>no uuid</b>"}
    )

    ada_id = await _user_id(ada)
    assert live.sent == [({ada_id}, tab), ({ada_id}, None)]


async def test_reading_and_refused_changes_signal_nobody(
    live: RecordingLiveUpdates, ada: AsyncClient
) -> None:
    live.sent.clear()

    await ada.get(ACCOUNTS)
    await ada.get("/api/v1/notifications")
    await ada.post(ACCOUNTS, json={"name": ""})
    await ada.delete(f"{ACCOUNTS}/{uuid.uuid4()}")

    assert live.sent == []


async def test_household_changes_reach_every_member_and_nobody_else(
    live: RecordingLiveUpdates, home: Home, ada: AsyncClient, bob: AsyncClient, cem: AsyncClient
) -> None:
    both = {await _user_id(ada), await _user_id(bob)}
    expense = await new_expense(ada, 5000)
    live.sent.clear()

    await put_split(ada, expense, equal_split(home.id, [home.ada, home.bob]))
    await own_account(bob)
    live.sent.clear()
    payment = {
        "from_member_id": home.bob,
        "to_member_id": home.ada,
        "amount_minor": 2500,
        "currency": "USD",
    }
    paid = (await settle(bob, home.id, payment)).json()
    await bob.delete(f"{HOUSEHOLDS}/{home.id}/settlements/{paid['id']}")

    assert [users for users, _ in live.sent] == [both, both]


async def test_members_hear_when_someone_joins_and_leaves(
    live: RecordingLiveUpdates, home: Home, ada: AsyncClient, bob: AsyncClient, cem: AsyncClient
) -> None:
    everyone = {await _user_id(person) for person in (ada, bob, cem)}

    await join(ada, cem, home.id)
    assert live.sent[-1][0] == everyone

    await cem.post(f"{HOUSEHOLDS}/{home.id}/leave")
    assert live.sent[-1][0] == everyone


async def test_the_recurring_job_signals_whom_it_posted_for(
    live: RecordingLiveUpdates,
    ada: AsyncClient,
    bob: AsyncClient,
    clock: FrozenClock,
    db_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from tests.integration.conftest import category_id

    body = {
        "name": "Netflix",
        "type": "expense",
        "account_id": await own_account(ada),
        "category_id": await category_id(ada, "Food", "expense"),
        "amount_minor": 1000,
        "frequency": "monthly",
        "start_date": "2026-01-15",
        "auto_post": True,
    }
    created = await ada.post("/api/v1/recurring", json=body)
    assert created.status_code == 201, created.text
    live.sent.clear()

    await run_recurring_job(db_session_factory, clock, live)

    assert live.sent == [({await _user_id(ada)}, None)]
