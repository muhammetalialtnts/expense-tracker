"""Helpers for household tests: three signed-in users (`ada`, `bob`, `cem`) and small builders.

Today is 2026-01-15 (UTC) unless a test moves the clock."""

from collections.abc import AsyncIterator
from dataclasses import dataclass
from http import HTTPStatus
from typing import Any

import pytest
from fastapi import FastAPI
from httpx import AsyncClient, Response

from tests.conftest import make_client
from tests.integration.conftest import category_id, post_json
from tests.support.users import sign_up

HOUSEHOLDS = "/api/v1/households"
INVITES = "/api/v1/household-invites"
TRANSACTIONS = "/api/v1/transactions"
ACCOUNTS = "/api/v1/accounts"


@pytest.fixture
async def cem(app: FastAPI) -> AsyncIterator[AsyncClient]:
    async with await make_client(app) as third:
        await sign_up(third, "cem@example.com", "Cem")
        yield third


@pytest.fixture
async def dan(app: FastAPI) -> AsyncIterator[AsyncClient]:
    async with await make_client(app) as fourth:
        await sign_up(fourth, "dan@example.com", "Dan")
        yield fourth


async def create_household(client: AsyncClient, name: str = "Home") -> dict[str, Any]:
    return await post_json(client, HOUSEHOLDS, {"name": name})


async def join(owner: AsyncClient, joiner: AsyncClient, household_id: str) -> dict[str, Any]:
    """The owner invites, the joiner accepts. Returns the joiner's household."""
    invite = await post_json(owner, f"{HOUSEHOLDS}/{household_id}/invites", {})
    response = await joiner.post(f"{INVITES}/accept", json={"token": invite["token"]})
    assert response.status_code == HTTPStatus.OK, response.text
    result: dict[str, Any] = response.json()
    return result


async def get_json(client: AsyncClient, url: str) -> Any:
    response = await client.get(url)
    assert response.status_code == HTTPStatus.OK, response.text
    return response.json()


async def own_account(client: AsyncClient, currency: str = "USD") -> str:
    accounts = (await get_json(client, ACCOUNTS))["data"]
    for account in accounts:
        if account["currency"] == currency:
            return str(account["id"])
    body = {"name": f"Account {currency}", "type": "bank", "currency": currency}
    return str((await post_json(client, ACCOUNTS, body))["id"])


async def new_expense(
    client: AsyncClient,
    amount_minor: int = 9000,
    *,
    currency: str = "USD",
    occurred_on: str = "2026-01-10",
    note: str = "private note",
) -> str:
    """One of the client's own expense transactions; returns its id."""
    body = {
        "type": "expense",
        "account_id": await own_account(client, currency),
        "category_id": await category_id(client, "Food", "expense"),
        "amount_minor": amount_minor,
        "occurred_on": occurred_on,
        "payee": "Secret Shop",
        "note": note,
    }
    return str((await post_json(client, TRANSACTIONS, body))["id"])


def equal_split(
    household_id: str, member_ids: list[str], description: str = "Dinner"
) -> dict[str, Any]:
    return {
        "household_id": household_id,
        "description": description,
        "split_mode": "equal",
        "member_ids": member_ids,
    }


def exact_split(
    household_id: str, shares: dict[str, int], description: str = "Dinner"
) -> dict[str, Any]:
    return {
        "household_id": household_id,
        "description": description,
        "split_mode": "exact",
        "shares": [
            {"member_id": member, "amount_minor": amount} for member, amount in shares.items()
        ],
    }


async def put_split(
    client: AsyncClient, transaction_id: str, body: dict[str, Any]
) -> dict[str, Any]:
    response = await client.put(f"{TRANSACTIONS}/{transaction_id}/split", json=body)
    assert response.status_code == HTTPStatus.OK, response.text
    result: dict[str, Any] = response.json()
    return result


async def settle(client: AsyncClient, household_id: str, body: dict[str, Any]) -> Response:
    """Record a payment with the client's own account, and a category if the client is who paid."""
    household = await get_json(client, f"{HOUSEHOLDS}/{household_id}")
    account: dict[str, Any] = {"account_id": await own_account(client, "USD")}
    if body["from_member_id"] == household["my_member_id"]:
        account["category_id"] = await category_id(client, "Food", "expense")
    return await client.post(f"{HOUSEHOLDS}/{household_id}/settlements", json=account | body)


@dataclass(frozen=True)
class Home:
    """A household of Ada (owner) and Bob."""

    id: str
    ada: str
    bob: str


@dataclass(frozen=True)
class Trio:
    """The same household with Cem too."""

    id: str
    ada: str
    bob: str
    cem: str


@pytest.fixture
async def home(ada: AsyncClient, bob: AsyncClient) -> Home:
    created = await create_household(ada)
    joined = await join(ada, bob, created["id"])
    return Home(id=created["id"], ada=created["my_member_id"], bob=joined["my_member_id"])


@pytest.fixture
async def trio(home: Home, ada: AsyncClient, cem: AsyncClient) -> Trio:
    joined = await join(ada, cem, home.id)
    return Trio(id=home.id, ada=home.ada, bob=home.bob, cem=joined["my_member_id"])


async def balances(client: AsyncClient, household_id: str) -> dict[tuple[str, str], int]:
    """(member id, currency) -> amount, with a check that each currency adds up to zero."""
    data = await get_json(client, f"{HOUSEHOLDS}/{household_id}/balances")
    totals: dict[str, int] = {}
    result: dict[tuple[str, str], int] = {}
    for row in data["balances"]:
        result[(row["member_id"], row["currency"])] = row["amount_minor"]
        totals[row["currency"]] = totals.get(row["currency"], 0) + row["amount_minor"]
    assert all(total == 0 for total in totals.values()), totals
    return result
