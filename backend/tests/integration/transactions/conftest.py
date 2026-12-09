"""Helpers for transaction tests: Ada starts with two USD accounts, one EUR account and the
default categories."""

from dataclasses import dataclass
from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient

TRANSACTIONS = "/api/v1/transactions"


@dataclass(frozen=True)
class Book:
    """Ids of Ada's accounts and categories."""

    wallet: str
    bank: str
    euro: str
    food: str
    rent: str
    salary: str


async def post_json(client: AsyncClient, url: str, body: dict[str, Any]) -> dict[str, Any]:
    response = await client.post(url, json=body)
    assert response.status_code == HTTPStatus.CREATED, response.text
    result: dict[str, Any] = response.json()
    return result


async def category_id(client: AsyncClient, name: str, kind: str) -> str:
    response = await client.get("/api/v1/categories", params={"kind": kind, "page_size": 100})
    return str(next(c["id"] for c in response.json()["data"] if c["name"] == name))


@pytest.fixture
async def book(ada: AsyncClient) -> Book:
    accounts = "/api/v1/accounts"
    wallet = await post_json(ada, accounts, {"name": "Wallet", "type": "cash", "currency": "USD"})
    bank = await post_json(
        ada,
        accounts,
        {"name": "Bank", "type": "bank", "currency": "USD", "opening_balance_minor": 100_000},
    )
    euro = await post_json(ada, accounts, {"name": "Euro", "type": "bank", "currency": "EUR"})
    return Book(
        wallet=wallet["id"],
        bank=bank["id"],
        euro=euro["id"],
        food=await category_id(ada, "Food", "expense"),
        rent=await category_id(ada, "Rent", "expense"),
        salary=await category_id(ada, "Salary", "income"),
    )
