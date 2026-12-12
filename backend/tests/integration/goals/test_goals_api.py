"""Create, read, update and delete savings goals, validation, and keeping users apart."""

from datetime import timedelta
from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient

from tests.integration.goals.conftest import GOALS, add_money, get_goal, make_goal
from tests.support.clock import FrozenClock

SOME_ID = "00000000-0000-0000-0000-000000000000"

# --- create ----------------------------------------------------------------------------------


async def test_create_returns_the_goal_with_nothing_saved(ada: AsyncClient) -> None:
    goal = await make_goal(ada)

    assert goal | {"id": "-", "created_at": "-", "updated_at": "-"} == {
        "id": "-",
        "name": "Holiday",
        "target_amount_minor": 100_000,
        "currency": "USD",
        "target_date": None,
        "saved_minor": 0,
        "remaining_minor": 100_000,
        "is_reached": False,
        "percent_saved": 0,
        "monthly_plan": "no_target_date",
        "monthly_amount_minor": None,
        "created_at": "-",
        "updated_at": "-",
    }


async def test_currency_defaults_to_the_users_default_currency(ada: AsyncClient) -> None:
    await ada.patch("/api/v1/me", json={"default_currency": "TRY"})

    response = await ada.post(GOALS, json={"name": "Car", "target_amount_minor": 5_000})

    assert response.json()["currency"] == "TRY"


async def test_name_is_trimmed(ada: AsyncClient) -> None:
    assert (await make_goal(ada, name="  Laptop "))["name"] == "Laptop"


@pytest.mark.parametrize(
    "overrides",
    [
        {"name": ""},
        {"name": "   "},
        {"name": "x" * 101},
        {"target_amount_minor": 0},
        {"target_amount_minor": -5},
        {"target_amount_minor": 10.5},
        {"target_amount_minor": "100"},
        {"currency": "XXX"},
        {"target_date": "next week"},
        {"saved_minor": 5},
    ],
)
async def test_create_rejects_invalid_bodies(ada: AsyncClient, overrides: dict[str, Any]) -> None:
    body = {"name": "Holiday", "target_amount_minor": 100_000, **overrides}

    response = await ada.post(GOALS, json=body)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


# --- monthly amount --------------------------------------------------------------------------


async def test_goal_with_a_date_shows_the_monthly_amount(ada: AsyncClient) -> None:
    goal = await make_goal(ada, target_date="2026-04-30")  # Jan, Feb, Mar, Apr: 4 months
    await add_money(ada, goal["id"], 10_000)

    found = (await ada.get(f"{GOALS}/{goal['id']}")).json()

    assert found["monthly_plan"] == "save_monthly"
    assert found["monthly_amount_minor"] == 22_500  # 90,000 / 4


async def test_monthly_amount_is_rounded_up(ada: AsyncClient) -> None:
    goal = await make_goal(ada, target_amount_minor=1_000, target_date="2026-03-01")

    assert goal["monthly_amount_minor"] == 334


async def test_a_date_this_month_asks_for_everything_now(ada: AsyncClient) -> None:
    goal = await make_goal(ada, target_date="2026-01-31")

    assert goal["monthly_amount_minor"] == 100_000


async def test_a_past_date_is_overdue_without_a_monthly_amount(ada: AsyncClient) -> None:
    goal = await make_goal(ada, target_date="2025-12-31")

    assert (goal["monthly_plan"], goal["monthly_amount_minor"]) == ("overdue", None)


async def test_a_reached_goal_needs_no_monthly_amount(ada: AsyncClient) -> None:
    goal = await make_goal(ada, target_date="2026-06-01")
    await add_money(ada, goal["id"], 100_000)

    found = (await ada.get(f"{GOALS}/{goal['id']}")).json()

    assert found["is_reached"] is True
    assert (found["percent_saved"], found["remaining_minor"]) == (100, 0)
    assert (found["monthly_plan"], found["monthly_amount_minor"]) == ("reached", None)


async def test_never_shows_100_percent_before_the_goal_is_reached(ada: AsyncClient) -> None:
    goal = await make_goal(ada)
    await add_money(ada, goal["id"], 99_999)

    found = (await ada.get(f"{GOALS}/{goal['id']}")).json()

    assert (found["percent_saved"], found["is_reached"]) == (99, False)


async def test_today_follows_the_users_timezone(ada: AsyncClient, clock: FrozenClock) -> None:
    clock.advance(timedelta(days=16, hours=8))  # 31 January 20:00 UTC, already February in Auckland
    goal = await make_goal(ada, target_date="2026-01-31")
    assert (await get_goal(ada, goal["id"]))["monthly_plan"] == "save_monthly"

    await ada.patch("/api/v1/me", json={"timezone": "Pacific/Auckland"})

    assert (await get_goal(ada, goal["id"]))["monthly_plan"] == "overdue"


# --- list and get ----------------------------------------------------------------------------


async def test_list_puts_dated_goals_first(ada: AsyncClient) -> None:
    await make_goal(ada, name="No date")
    await make_goal(ada, name="Later", target_date="2026-09-01")
    await make_goal(ada, name="Sooner", target_date="2026-03-01")

    body = (await ada.get(GOALS)).json()

    assert [goal["name"] for goal in body["data"]] == ["Sooner", "Later", "No date"]
    assert body["meta"]["total"] == 3


async def test_list_is_paginated(ada: AsyncClient) -> None:
    for number in range(3):
        await make_goal(ada, name=f"Goal {number}")

    body = (await ada.get(GOALS, params={"page": 2, "page_size": 2})).json()

    assert len(body["data"]) == 1
    assert body["meta"] == {"page": 2, "page_size": 2, "total": 3}


async def test_list_is_empty_for_a_new_user(ada: AsyncClient) -> None:
    body = (await ada.get(GOALS)).json()

    assert body == {"data": [], "meta": {"page": 1, "page_size": 50, "total": 0}}


async def test_unknown_goal_is_404(ada: AsyncClient) -> None:
    response = await ada.get(f"{GOALS}/{SOME_ID}")

    assert response.status_code == HTTPStatus.NOT_FOUND
    assert response.json()["error"]["code"] == "GOAL_NOT_FOUND"


# --- update ----------------------------------------------------------------------------------


async def test_update_changes_only_the_fields_sent(ada: AsyncClient) -> None:
    goal = await make_goal(ada, target_date="2026-06-01")

    response = await ada.patch(f"{GOALS}/{goal['id']}", json={"name": "Trip"})

    body = response.json()
    assert (body["name"], body["target_amount_minor"], body["target_date"]) == (
        "Trip",
        100_000,
        "2026-06-01",
    )


async def test_update_can_clear_the_date(ada: AsyncClient) -> None:
    goal = await make_goal(ada, target_date="2026-06-01")

    response = await ada.patch(f"{GOALS}/{goal['id']}", json={"target_date": None})

    assert response.json()["target_date"] is None
    assert response.json()["monthly_plan"] == "no_target_date"


async def test_lowering_the_target_below_what_is_saved_reaches_the_goal(ada: AsyncClient) -> None:
    goal = await make_goal(ada)
    await add_money(ada, goal["id"], 50_000)

    response = await ada.patch(f"{GOALS}/{goal['id']}", json={"target_amount_minor": 40_000})

    assert response.json()["is_reached"] is True
    assert response.json()["saved_minor"] == 50_000


async def test_currency_can_change_while_the_goal_has_no_entries(ada: AsyncClient) -> None:
    goal = await make_goal(ada)

    response = await ada.patch(f"{GOALS}/{goal['id']}", json={"currency": "eur"})

    assert response.json()["currency"] == "EUR"


async def test_currency_cannot_change_once_there_are_entries(ada: AsyncClient) -> None:
    goal = await make_goal(ada)
    await add_money(ada, goal["id"], 1_000)

    response = await ada.patch(f"{GOALS}/{goal['id']}", json={"currency": "EUR"})

    assert response.status_code == HTTPStatus.CONFLICT
    assert response.json()["error"]["code"] == "GOAL_CURRENCY_LOCKED"


async def test_sending_the_same_currency_is_fine_with_entries(ada: AsyncClient) -> None:
    goal = await make_goal(ada)
    await add_money(ada, goal["id"], 1_000)

    response = await ada.patch(f"{GOALS}/{goal['id']}", json={"currency": "USD", "name": "Trip"})

    assert response.status_code == HTTPStatus.OK


@pytest.mark.parametrize(
    "body",
    [
        {"name": None},
        {"name": ""},
        {"target_amount_minor": None},
        {"target_amount_minor": 0},
        {"currency": None},
        {"currency": "XXX"},
        {"saved_minor": 5},
    ],
)
async def test_update_rejects_invalid_bodies(ada: AsyncClient, body: dict[str, Any]) -> None:
    goal = await make_goal(ada)

    response = await ada.patch(f"{GOALS}/{goal['id']}", json=body)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


# --- delete ----------------------------------------------------------------------------------


async def test_delete_removes_the_goal_and_its_entries(ada: AsyncClient) -> None:
    goal = await make_goal(ada)
    await add_money(ada, goal["id"], 1_000)

    response = await ada.delete(f"{GOALS}/{goal['id']}")

    assert response.status_code == HTTPStatus.NO_CONTENT
    assert (await ada.get(f"{GOALS}/{goal['id']}")).status_code == HTTPStatus.NOT_FOUND
    assert (await ada.get(f"{GOALS}/{goal['id']}/entries")).status_code == HTTPStatus.NOT_FOUND


# --- other users and anonymous ---------------------------------------------------------------


async def test_another_users_goal_is_404_everywhere(ada: AsyncClient, bob: AsyncClient) -> None:
    goal = await make_goal(ada)
    entry = await add_money(ada, goal["id"], 1_000)
    url = f"{GOALS}/{goal['id']}"

    responses = [
        await bob.get(url),
        await bob.patch(url, json={"name": "Mine now"}),
        await bob.delete(url),
        await bob.get(f"{url}/entries"),
        await bob.post(f"{url}/entries", json={"amount_minor": 5}),
        await bob.delete(f"{url}/entries/{entry['id']}"),
    ]

    assert [response.status_code for response in responses] == [HTTPStatus.NOT_FOUND] * 6
    assert (await bob.get(GOALS)).json()["data"] == []
    assert (await ada.get(url)).json()["saved_minor"] == 1_000


async def test_every_endpoint_requires_sign_in(client: AsyncClient) -> None:
    url = f"{GOALS}/{SOME_ID}"

    responses = [
        await client.get(GOALS),
        await client.post(GOALS, json={"name": "A", "target_amount_minor": 1}),
        await client.get(url),
        await client.patch(url, json={"name": "A"}),
        await client.delete(url),
        await client.get(f"{url}/entries"),
        await client.post(f"{url}/entries", json={"amount_minor": 1}),
        await client.delete(f"{url}/entries/{SOME_ID}"),
    ]

    assert [response.status_code for response in responses] == [HTTPStatus.UNAUTHORIZED] * 8
