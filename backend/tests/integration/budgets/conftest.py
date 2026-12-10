"""Helpers for budget tests. Today is 2026-01-15 (UTC) unless a test moves the clock."""

from typing import Any

from httpx import AsyncClient

from tests.integration.conftest import Book, post_json

BUDGETS = "/api/v1/budgets"
TRANSACTIONS = "/api/v1/transactions"


async def make_budget(client: AsyncClient, book: Book, **overrides: Any) -> dict[str, Any]:
    """A 100.00 USD food budget for January 2026."""
    body = {"category_id": book.food, "month": "2026-01", "amount_minor": 10_000, **overrides}
    return await post_json(client, BUDGETS, body)


async def spend(
    client: AsyncClient, account_id: str, category_id: str, amount_minor: int, occurred_on: str
) -> None:
    body = {
        "type": "expense",
        "account_id": account_id,
        "category_id": category_id,
        "amount_minor": amount_minor,
        "occurred_on": occurred_on,
    }
    await post_json(client, TRANSACTIONS, body)
