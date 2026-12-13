"""Household payments in people's own accounts: the payer's expense, the receiver's repayment."""

from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient

from tests.integration.conftest import category_id, post_json
from tests.integration.households.conftest import (
    ACCOUNTS,
    HOUSEHOLDS,
    TRANSACTIONS,
    Home,
    Trio,
    balances,
    equal_split,
    get_json,
    new_expense,
    own_account,
    put_split,
    settle,
)


async def _open_account(client: AsyncClient, balance: int = 100_000) -> str:
    body = {"name": "Bank", "type": "bank", "currency": "USD", "opening_balance_minor": balance}
    return str((await post_json(client, ACCOUNTS, body))["id"])


async def _balance(client: AsyncClient) -> int:
    accounts = (await get_json(client, ACCOUNTS))["data"]
    return int(sum(a["current_balance_minor"] for a in accounts if a["currency"] == "USD"))


def _bob_pays_ada(home: Home | Trio, amount: int = 25_000) -> dict[str, Any]:
    return {
        "from_member_id": home.bob,
        "to_member_id": home.ada,
        "amount_minor": amount,
        "currency": "USD",
    }


async def _add(client: AsyncClient, home: Home | Trio, settlement_id: str, **body: Any) -> Any:
    return await client.post(
        f"{HOUSEHOLDS}/{home.id}/settlements/{settlement_id}/account",
        json={"account_id": await own_account(client), **body},
    )


async def _summary(client: AsyncClient) -> dict[str, Any]:
    result: dict[str, Any] = await get_json(
        client, "/api/v1/stats/summary?date_from=2026-01-01&date_to=2026-01-31"
    )
    return result


@pytest.fixture
async def groceries(home: Home, ada: AsyncClient, bob: AsyncClient) -> Home:
    """Both start with 1000.00. Ada buys groceries for 500.00 and splits them with Bob."""
    await _open_account(ada)
    await _open_account(bob)
    await put_split(ada, await new_expense(ada, 50_000), equal_split(home.id, [home.ada, home.bob]))
    return home


async def test_groceries_split_in_half_end_up_fair_in_both_accounts(
    groceries: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    assert (await _balance(ada), await _balance(bob)) == (50_000, 100_000)

    paid = (await settle(bob, groceries.id, _bob_pays_ada(groceries))).json()
    assert (await _balance(ada), await _balance(bob)) == (50_000, 75_000)

    added = await _add(ada, groceries, paid["id"])

    assert added.status_code == HTTPStatus.OK
    assert added.json()["is_in_my_account"] is True
    assert (await _balance(ada), await _balance(bob)) == (75_000, 75_000)
    assert set((await balances(ada, groceries.id)).values()) <= {0}


async def test_money_paid_back_is_not_income_and_the_share_is_spending(
    groceries: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    income_before = (await _summary(ada))["income_minor"]
    paid = (await settle(bob, groceries.id, _bob_pays_ada(groceries))).json()
    await _add(ada, groceries, paid["id"])

    assert (await _summary(ada))["income_minor"] == income_before
    repayment = (await get_json(ada, f"{TRANSACTIONS}?type=repayment"))["data"][0]
    assert (repayment["category_id"], repayment["payee"]) == (None, "Bob")
    expense = (await get_json(bob, TRANSACTIONS))["data"][0]
    assert (expense["type"], expense["amount_minor"], expense["payee"]) == (
        "expense",
        25_000,
        "Ada",
    )
    assert "repayment" in (await ada.get(f"{TRANSACTIONS}/export.csv")).text


async def test_each_person_only_learns_about_their_own_account(
    groceries: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    await settle(bob, groceries.id, _bob_pays_ada(groceries))

    url = f"{HOUSEHOLDS}/{groceries.id}/settlements"
    seen_by_bob = (await get_json(bob, url))["data"][0]
    seen_by_ada = (await get_json(ada, url))["data"][0]

    assert (seen_by_bob["is_in_my_account"], seen_by_bob["can_add_to_account"]) == (True, False)
    assert (seen_by_ada["is_in_my_account"], seen_by_ada["can_add_to_account"]) == (False, True)
    assert not {key for key in seen_by_ada if "transaction" in key or key == "account_id"}


async def test_a_bystander_cannot_add_the_payment(
    trio: Trio, bob: AsyncClient, cem: AsyncClient
) -> None:
    paid = (await settle(bob, trio.id, _bob_pays_ada(trio))).json()

    response = await _add(cem, trio, paid["id"])

    assert response.status_code == HTTPStatus.FORBIDDEN
    listed = await get_json(cem, f"{HOUSEHOLDS}/{trio.id}/settlements")
    assert listed["data"][0]["can_add_to_account"] is False


async def test_a_payment_is_added_once(groceries: Home, ada: AsyncClient, bob: AsyncClient) -> None:
    paid = (await settle(bob, groceries.id, _bob_pays_ada(groceries))).json()
    await _add(ada, groceries, paid["id"])

    again = await _add(ada, groceries, paid["id"])

    assert again.status_code == HTTPStatus.CONFLICT
    assert again.json()["error"]["code"] == "SETTLEMENT_ALREADY_ADDED"
    assert await _balance(ada) == 75_000


async def test_deleting_the_payment_puts_the_money_back(groceries: Home, bob: AsyncClient) -> None:
    paid = (await settle(bob, groceries.id, _bob_pays_ada(groceries))).json()

    deleted = await bob.delete(f"{HOUSEHOLDS}/{groceries.id}/settlements/{paid['id']}")

    assert deleted.status_code == HTTPStatus.NO_CONTENT
    assert await _balance(bob) == 100_000


async def test_a_payment_the_other_person_added_is_deleted_there_first(
    groceries: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    paid = (await settle(bob, groceries.id, _bob_pays_ada(groceries))).json()
    await _add(ada, groceries, paid["id"])
    url = f"{HOUSEHOLDS}/{groceries.id}/settlements/{paid['id']}"

    refused = await bob.delete(url)
    repayment = (await get_json(ada, f"{TRANSACTIONS}?type=repayment"))["data"][0]
    assert (await ada.delete(f"{TRANSACTIONS}/{repayment['id']}")).status_code == 204
    deleted = await bob.delete(url)

    assert refused.status_code == HTTPStatus.CONFLICT
    assert refused.json()["error"]["code"] == "SETTLEMENT_IN_ACCOUNT"
    assert deleted.status_code == HTTPStatus.NO_CONTENT
    assert (await _balance(ada), await _balance(bob)) == (50_000, 100_000)


async def test_deleting_only_the_transaction_keeps_the_payment_and_it_can_be_added_again(
    groceries: Home, bob: AsyncClient
) -> None:
    paid = (await settle(bob, groceries.id, _bob_pays_ada(groceries))).json()
    expense = (await get_json(bob, TRANSACTIONS))["data"][0]

    await bob.delete(f"{TRANSACTIONS}/{expense['id']}")
    food = await category_id(bob, "Food", "expense")
    added = await _add(bob, groceries, paid["id"], category_id=food)

    assert added.status_code == HTTPStatus.OK
    assert await _balance(bob) == 75_000


async def test_the_amount_of_a_linked_transaction_is_fixed_but_its_note_is_not(
    groceries: Home, bob: AsyncClient
) -> None:
    await settle(bob, groceries.id, _bob_pays_ada(groceries))
    expense = (await get_json(bob, TRANSACTIONS))["data"][0]
    url = f"{TRANSACTIONS}/{expense['id']}"

    amount = await bob.patch(url, json={"amount_minor": 1})
    note = await bob.patch(url, json={"note": "thanks"})

    assert amount.status_code == HTTPStatus.CONFLICT
    assert amount.json()["error"]["code"] == "SETTLEMENT_MISMATCH"
    assert note.status_code == HTTPStatus.OK


async def test_an_account_is_required(home: Home, bob: AsyncClient) -> None:
    response = await bob.post(f"{HOUSEHOLDS}/{home.id}/settlements", json=_bob_pays_ada(home))

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


@pytest.mark.parametrize("problem", ["their account", "currency", "no category", "income category"])
async def test_the_account_and_category_must_fit(
    groceries: Home, ada: AsyncClient, bob: AsyncClient, problem: str
) -> None:
    fields: dict[str, Any] = {
        "their account": {"account_id": await own_account(ada)},
        "currency": {"account_id": await own_account(bob, "EUR")},
        "no category": {"category_id": None},
        "income category": {"category_id": await category_id(bob, "Salary", "income")},
    }[problem]

    response = await settle(bob, groceries.id, _bob_pays_ada(groceries) | fields)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "INVALID_SETTLEMENT"
    assert (await get_json(bob, f"{HOUSEHOLDS}/{groceries.id}/settlements"))["data"] == []
    assert await _balance(bob) == 100_000


async def test_a_repayment_cannot_be_made_up(ada: AsyncClient) -> None:
    body = {
        "type": "repayment",
        "account_id": await own_account(ada),
        "amount_minor": 100,
        "occurred_on": "2026-01-10",
    }

    assert (await ada.post(TRANSACTIONS, json=body)).status_code == 422
