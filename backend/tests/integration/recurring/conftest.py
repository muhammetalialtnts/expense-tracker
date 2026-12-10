"""Helpers for recurring payment tests. Today is 2026-01-15 (UTC) unless a test moves the clock."""

from typing import Any

from httpx import AsyncClient

from tests.integration.conftest import Book, post_json

RECURRING = "/api/v1/recurring"


def payment_body(book: Book, **overrides: Any) -> dict[str, Any]:
    """A monthly 12.00 USD rent from the bank account, due on the 31st."""
    return {
        "name": "Rent",
        "type": "expense",
        "account_id": book.bank,
        "category_id": book.rent,
        "amount_minor": 1200,
        "frequency": "monthly",
        "start_date": "2026-01-31",
        **overrides,
    }


async def make_payment(client: AsyncClient, book: Book, **overrides: Any) -> dict[str, Any]:
    return await post_json(client, RECURRING, payment_body(book, **overrides))
