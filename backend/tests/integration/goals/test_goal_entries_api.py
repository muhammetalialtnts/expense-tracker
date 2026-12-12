"""Adding and taking out money, the "never below zero" rule, and that accounts stay untouched."""

from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient

from tests.integration.conftest import Book
from tests.integration.goals.conftest import GOALS, add_money, get_goal, make_goal

SOME_ID = "00000000-0000-0000-0000-000000000000"


async def test_adding_money_returns_the_entry_dated_today(ada: AsyncClient) -> None:
    goal = await make_goal(ada)

    entry = await add_money(ada, goal["id"], 25_000, note="Birthday money")

    assert entry | {"id": "-", "created_at": "-"} == {
        "id": "-",
        "goal_id": goal["id"],
        "amount_minor": 25_000,
        "entry_date": "2026-01-15",
        "note": "Birthday money",
        "created_at": "-",
    }
    assert (await get_goal(ada, goal["id"]))["saved_minor"] == 25_000


async def test_entry_date_can_be_given(ada: AsyncClient) -> None:
    goal = await make_goal(ada)

    entry = await add_money(ada, goal["id"], 100, entry_date="2025-11-02")

    assert entry["entry_date"] == "2025-11-02"


async def test_taking_money_out_lowers_the_saved_amount(ada: AsyncClient) -> None:
    goal = await make_goal(ada)
    await add_money(ada, goal["id"], 30_000)

    await add_money(ada, goal["id"], -10_000)

    assert (await get_goal(ada, goal["id"]))["saved_minor"] == 20_000


async def test_taking_out_everything_is_allowed(ada: AsyncClient) -> None:
    goal = await make_goal(ada)
    await add_money(ada, goal["id"], 30_000)

    await add_money(ada, goal["id"], -30_000)

    assert (await get_goal(ada, goal["id"]))["saved_minor"] == 0


async def test_cannot_take_out_more_than_is_saved(ada: AsyncClient) -> None:
    goal = await make_goal(ada)
    await add_money(ada, goal["id"], 30_000)

    response = await ada.post(f"{GOALS}/{goal['id']}/entries", json={"amount_minor": -30_001})

    assert response.status_code == HTTPStatus.CONFLICT
    assert response.json()["error"]["code"] == "GOAL_BALANCE_TOO_LOW"
    assert (await get_goal(ada, goal["id"]))["saved_minor"] == 30_000


async def test_cannot_take_money_out_of_an_empty_goal(ada: AsyncClient) -> None:
    goal = await make_goal(ada)

    response = await ada.post(f"{GOALS}/{goal['id']}/entries", json={"amount_minor": -1})

    assert response.status_code == HTTPStatus.CONFLICT


@pytest.mark.parametrize(
    "body",
    [
        {"amount_minor": 0},
        {"amount_minor": 1.5},
        {"amount_minor": "10"},
        {},
        {"amount_minor": 10, "entry_date": "yesterday"},
        {"amount_minor": 10, "note": "x" * 201},
        {"amount_minor": 10, "note": ""},
        {"amount_minor": 10, "goal_id": SOME_ID},
    ],
)
async def test_entry_rejects_invalid_bodies(ada: AsyncClient, body: dict[str, Any]) -> None:
    goal = await make_goal(ada)

    response = await ada.post(f"{GOALS}/{goal['id']}/entries", json=body)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


async def test_entries_are_listed_newest_first(ada: AsyncClient) -> None:
    goal = await make_goal(ada)
    await add_money(ada, goal["id"], 100, entry_date="2026-01-02")
    await add_money(ada, goal["id"], 300, entry_date="2026-01-10")
    await add_money(ada, goal["id"], 200, entry_date="2026-01-05")

    body = (await ada.get(f"{GOALS}/{goal['id']}/entries")).json()

    assert [entry["amount_minor"] for entry in body["data"]] == [300, 200, 100]
    assert body["meta"]["total"] == 3


async def test_entries_are_paginated(ada: AsyncClient) -> None:
    goal = await make_goal(ada)
    for amount in (1, 2, 3):
        await add_money(ada, goal["id"], amount)

    body = (await ada.get(f"{GOALS}/{goal['id']}/entries", params={"page_size": 2})).json()

    assert (len(body["data"]), body["meta"]["total"]) == (2, 3)


async def test_deleting_an_entry_changes_the_saved_amount(ada: AsyncClient) -> None:
    goal = await make_goal(ada)
    entry = await add_money(ada, goal["id"], 5_000)
    await add_money(ada, goal["id"], 2_000)

    response = await ada.delete(f"{GOALS}/{goal['id']}/entries/{entry['id']}")

    assert response.status_code == HTTPStatus.NO_CONTENT
    assert (await get_goal(ada, goal["id"]))["saved_minor"] == 2_000


async def test_deleting_a_withdrawal_adds_the_money_back(ada: AsyncClient) -> None:
    goal = await make_goal(ada)
    await add_money(ada, goal["id"], 5_000)
    withdrawal = await add_money(ada, goal["id"], -2_000)

    await ada.delete(f"{GOALS}/{goal['id']}/entries/{withdrawal['id']}")

    assert (await get_goal(ada, goal["id"]))["saved_minor"] == 5_000


async def test_cannot_delete_a_deposit_that_was_already_taken_out(ada: AsyncClient) -> None:
    goal = await make_goal(ada)
    deposit = await add_money(ada, goal["id"], 5_000)
    await add_money(ada, goal["id"], -3_000)

    response = await ada.delete(f"{GOALS}/{goal['id']}/entries/{deposit['id']}")

    assert response.status_code == HTTPStatus.CONFLICT
    assert response.json()["error"]["code"] == "GOAL_BALANCE_TOO_LOW"
    assert (await get_goal(ada, goal["id"]))["saved_minor"] == 2_000


async def test_unknown_entry_is_404(ada: AsyncClient) -> None:
    goal = await make_goal(ada)

    response = await ada.delete(f"{GOALS}/{goal['id']}/entries/{SOME_ID}")

    assert response.status_code == HTTPStatus.NOT_FOUND
    assert response.json()["error"]["code"] == "GOAL_ENTRY_NOT_FOUND"


async def test_an_entry_of_another_goal_is_404(ada: AsyncClient) -> None:
    first = await make_goal(ada, name="First")
    second = await make_goal(ada, name="Second")
    entry = await add_money(ada, first["id"], 100)

    response = await ada.delete(f"{GOALS}/{second['id']}/entries/{entry['id']}")

    assert response.status_code == HTTPStatus.NOT_FOUND


async def test_goals_do_not_move_money_in_accounts(ada: AsyncClient, book: Book) -> None:
    before = (await ada.get("/api/v1/accounts")).json()
    transactions_before = (await ada.get("/api/v1/transactions")).json()["meta"]["total"]
    goal = await make_goal(ada)

    await add_money(ada, goal["id"], 40_000)
    await add_money(ada, goal["id"], -10_000)

    after = (await ada.get("/api/v1/accounts")).json()
    assert [a["current_balance_minor"] for a in after["data"]] == [
        a["current_balance_minor"] for a in before["data"]
    ]
    assert (await ada.get("/api/v1/transactions")).json()["meta"]["total"] == transactions_before
