"""Helpers for assistant tests. Today is 2026-01-15 (UTC) unless a test moves the clock."""

from http import HTTPStatus
from typing import Any

from httpx import AsyncClient, Response

from app.modules.ai.client import ToolCall, ToolResults
from tests.integration.conftest import Book, post_json
from tests.support.ai import FakeAi

MESSAGES = "/api/v1/assistant/messages"
TRANSACTIONS = "/api/v1/transactions"
ANSWER = "Here you go."


async def ask(
    client: AsyncClient, question: str = "How much did I spend?", **body: Any
) -> Response:
    return await client.post(MESSAGES, json={"language": "en", "question": question, **body})


async def call_tool(
    client: AsyncClient, ai: FakeAi, name: str, arguments: dict[str, Any]
) -> dict[str, Any]:
    """Has the model call one tool, and returns what the tool gave back to the model."""
    ai.will_call(ToolCall(name=name, arguments=arguments, id="call-1"))
    ai.will_say(ANSWER)
    response = await ask(client)
    assert response.status_code == HTTPStatus.OK, response.text
    last = ai.calls[-1].messages[-1]
    assert isinstance(last, ToolResults)
    result: dict[str, Any] = last.results[0].result
    return result


async def spend(
    client: AsyncClient,
    account_id: str,
    category_id: str,
    amount_minor: int,
    day: str,
    **extra: Any,
) -> dict[str, Any]:
    return await post_json(
        client,
        TRANSACTIONS,
        {
            "type": "expense",
            "account_id": account_id,
            "category_id": category_id,
            "amount_minor": amount_minor,
            "occurred_on": day,
            **extra,
        },
    )


async def seed_two_months(client: AsyncClient, book: Book) -> None:
    """December 2025: food 100.00, rent 1,000.00. January 2026: food 250.00 (two payments),
    a 40.00 EUR food payment and a 3,000.00 salary."""
    await spend(client, book.bank, book.food, 10_000, "2025-12-10", payee="Old Market")
    await spend(client, book.bank, book.rent, 100_000, "2025-12-01", payee="Landlord")
    await spend(client, book.bank, book.food, 20_000, "2026-01-05", payee="SuperMart")
    await spend(
        client, book.wallet, book.food, 5_000, "2026-01-12", payee="Corner Shop", note="snacks"
    )
    await spend(client, book.euro, book.food, 4_000, "2026-01-08", payee="Bakery")
    await post_json(
        client,
        TRANSACTIONS,
        {
            "type": "income",
            "account_id": book.bank,
            "category_id": book.salary,
            "amount_minor": 300_000,
            "occurred_on": "2026-01-02",
        },
    )
