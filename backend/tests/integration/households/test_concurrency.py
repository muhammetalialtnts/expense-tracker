"""Requests that arrive at the same time, and limits that must survive a refused request (whose own
transaction rolls back). These tests really commit to the test database (the
other tests roll back), so each one removes everything it created.

The outcome of a race may legitimately go either way; what must hold is the invariant."""

import asyncio
from collections.abc import AsyncIterator
from dataclasses import dataclass
from datetime import timedelta
from http import HTTPStatus

import pytest
from fastapi import FastAPI
from httpx import AsyncClient
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import create_async_engine

from app.core.config import Settings
from app.main import create_app
from app.models import Household, RateLimitWindow, User
from tests.conftest import FROZEN_NOW, make_client
from tests.integration.households.conftest import (
    HOUSEHOLDS,
    INVITES,
    TRANSACTIONS,
    balances,
    create_household,
    equal_split,
    get_json,
    join,
    new_expense,
    put_split,
)
from tests.support.clock import FrozenClock
from tests.support.users import sign_up


@dataclass
class Live:
    """Three signed-in users against the real database."""

    ada: AsyncClient
    bob: AsyncClient
    cem: AsyncClient
    clock: FrozenClock


@pytest.fixture
async def live(settings: Settings, migrated_database: str) -> AsyncIterator[Live]:
    app: FastAPI = create_app(settings)
    clock = FrozenClock(FROZEN_NOW)
    app.state.clock = clock
    emails = ["race-ada@example.com", "race-bob@example.com", "race-cem@example.com"]
    clients = [await make_client(app) for _ in emails]
    try:
        for client, email in zip(clients, emails, strict=True):
            await sign_up(client, email, email.split("-")[1].split("@")[0].title())
        yield Live(*clients, clock)
    finally:
        for client in clients:
            await client.aclose()
        cleanup = create_async_engine(migrated_database)
        async with cleanup.begin() as connection:
            await connection.execute(delete(RateLimitWindow))
            await connection.execute(delete(Household))
            await connection.execute(delete(User).where(User.email.in_(emails)))
        await cleanup.dispose()
        await app.state.engine.dispose()


async def test_two_people_cannot_use_one_invite_at_the_same_time(live: Live) -> None:
    created = await create_household(live.ada)
    invite = (await live.ada.post(f"{HOUSEHOLDS}/{created['id']}/invites")).json()

    results = await asyncio.gather(
        live.bob.post(f"{INVITES}/accept", json={"token": invite["token"]}),
        live.cem.post(f"{INVITES}/accept", json={"token": invite["token"]}),
    )

    assert sorted(response.status_code for response in results) == [
        HTTPStatus.OK,
        HTTPStatus.NOT_FOUND,
    ]
    assert (await get_json(live.ada, f"{HOUSEHOLDS}/{created['id']}"))["member_count"] == 2


@pytest.mark.parametrize("round_number", range(3))
async def test_leaving_while_being_added_to_an_expense_never_leaves_a_debt_behind(
    live: Live, round_number: int
) -> None:
    created = await create_household(live.ada, f"Race {round_number}")
    bob = await join(live.ada, live.bob, created["id"])
    transaction_id = await new_expense(live.ada, 5000)

    leave, split = await asyncio.gather(
        live.bob.post(f"{HOUSEHOLDS}/{created['id']}/leave"),
        live.ada.put(
            f"{TRANSACTIONS}/{transaction_id}/split",
            json=equal_split(created["id"], [created["my_member_id"], bob["my_member_id"]]),
        ),
    )

    assert {leave.status_code, split.status_code} <= {
        HTTPStatus.NO_CONTENT,
        HTTPStatus.CONFLICT,
        HTTPStatus.OK,
        HTTPStatus.UNPROCESSABLE_ENTITY,
    }
    detail = await get_json(live.ada, f"{HOUSEHOLDS}/{created['id']}")
    bob_row = next(member for member in detail["members"] if member["id"] == bob["my_member_id"])
    owed_by_bob = (await balances(live.ada, created["id"])).get((bob["my_member_id"], "USD"), 0)
    assert bob_row["is_active"] or owed_by_bob == 0


@pytest.mark.parametrize("round_number", range(3))
async def test_changing_the_amount_while_splitting_keeps_them_equal(
    live: Live, round_number: int
) -> None:
    created = await create_household(live.ada, f"Race {round_number}")
    bob = await join(live.ada, live.bob, created["id"])
    transaction_id = await new_expense(live.ada, 5000)
    members = [created["my_member_id"], bob["my_member_id"]]

    patch, split = await asyncio.gather(
        live.ada.patch(f"{TRANSACTIONS}/{transaction_id}", json={"amount_minor": 7001}),
        live.ada.put(
            f"{TRANSACTIONS}/{transaction_id}/split", json=equal_split(created["id"], members)
        ),
    )

    assert patch.status_code == HTTPStatus.OK
    assert split.status_code == HTTPStatus.OK
    transaction = await get_json(live.ada, f"{TRANSACTIONS}/{transaction_id}")
    expense = await get_json(live.ada, f"{TRANSACTIONS}/{transaction_id}/split")
    assert expense["amount_minor"] == transaction["amount_minor"]
    assert sum(share["amount_minor"] for share in expense["shares"]) == transaction["amount_minor"]
    await balances(live.bob, created["id"])


@pytest.mark.parametrize("round_number", range(5))
async def test_two_edits_at_once_keep_the_split_equal_to_the_transaction(
    live: Live, round_number: int
) -> None:
    created = await create_household(live.ada, f"Race {round_number}")
    bob = await join(live.ada, live.bob, created["id"])
    transaction_id = await new_expense(live.ada, 5000)
    members = [created["my_member_id"], bob["my_member_id"]]
    await put_split(live.ada, transaction_id, equal_split(created["id"], members))

    edits = await asyncio.gather(
        live.ada.patch(f"{TRANSACTIONS}/{transaction_id}", json={"amount_minor": 7001}),
        live.ada.patch(f"{TRANSACTIONS}/{transaction_id}", json={"occurred_on": "2026-01-12"}),
    )

    assert [edit.status_code for edit in edits] == [HTTPStatus.OK, HTTPStatus.OK]
    expense = await get_json(live.ada, f"{TRANSACTIONS}/{transaction_id}/split")
    assert expense["amount_minor"] == 7001
    assert expense["occurred_on"] == "2026-01-12"


async def test_settling_while_leaving_never_leaves_a_debt_behind(live: Live) -> None:
    created = await create_household(live.ada)
    bob = await join(live.ada, live.bob, created["id"])
    members = [created["my_member_id"], bob["my_member_id"]]
    await put_split(
        live.ada, await new_expense(live.ada, 4000), equal_split(created["id"], members)
    )
    settlement = {
        "from_member_id": bob["my_member_id"],
        "to_member_id": created["my_member_id"],
        "amount_minor": 2000,
        "currency": "USD",
    }

    await asyncio.gather(
        live.bob.post(f"{HOUSEHOLDS}/{created['id']}/leave"),
        live.bob.post(f"{HOUSEHOLDS}/{created['id']}/settlements", json=settlement),
    )

    detail = await get_json(live.ada, f"{HOUSEHOLDS}/{created['id']}")
    bob_row = next(member for member in detail["members"] if member["id"] == bob["my_member_id"])
    owed_by_bob = (await balances(live.ada, created["id"])).get((bob["my_member_id"], "USD"), 0)
    assert bob_row["is_active"] or owed_by_bob == 0


async def test_attempts_at_the_same_moment_are_all_counted(live: Live) -> None:
    responses = await asyncio.gather(
        *(live.ada.post(f"{INVITES}/preview", json={"token": f"guess-{n}"}) for n in range(12))
    )

    statuses = [response.status_code for response in responses]
    assert statuses.count(HTTPStatus.TOO_MANY_REQUESTS) == 2


async def test_guessing_tokens_is_rate_limited(live: Live) -> None:
    statuses = [
        (await live.ada.post(f"{INVITES}/preview", json={"token": f"guess-{n}"})).status_code
        for n in range(12)
    ]

    assert statuses[:10] == [HTTPStatus.NOT_FOUND] * 10
    assert statuses[10:] == [HTTPStatus.TOO_MANY_REQUESTS] * 2


async def test_the_limit_is_per_user_and_resets_with_time(live: Live) -> None:
    for n in range(10):
        await live.ada.post(f"{INVITES}/accept", json={"token": f"guess-{n}"})

    assert (
        await live.ada.post(f"{INVITES}/accept", json={"token": "x"})
    ).status_code == HTTPStatus.TOO_MANY_REQUESTS
    assert (
        await live.cem.post(f"{INVITES}/accept", json={"token": "x"})
    ).status_code == HTTPStatus.NOT_FOUND
    live.clock.advance(timedelta(seconds=61))
    assert (
        await live.ada.post(f"{INVITES}/accept", json={"token": "x"})
    ).status_code == HTTPStatus.NOT_FOUND
