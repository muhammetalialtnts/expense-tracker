"""POST /semantic-search and /semantic-search/receipt-readings."""

from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient, Response
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Receipt, ReceiptReading, SearchDocument
from app.modules.ai.client import ToolCall, ToolResults, UserMessage
from app.modules.ai.errors import AiBusyError
from tests.integration.assistant.conftest import ask, spend
from tests.integration.conftest import Book
from tests.integration.receipts.conftest import JPEG, PNG
from tests.support.ai import FakeAi, turn_on_ai

URL = "/api/v1/semantic-search"
READINGS = f"{URL}/receipt-readings"
NOTHING: dict[str, list[int]] = {"transactions": [], "help": []}
DAY = "2026-01-10"
READING = {"is_receipt": True, "text": "BLUETOOTH HEADPHONES 49.00", "type": "expense"}


@pytest.fixture
async def ready(ada: AsyncClient, ai: FakeAi, book: Book) -> AsyncClient:
    await turn_on_ai(ada)
    return ada


async def search(client: AsyncClient, query: str = "headphones", language: str = "en") -> Response:
    return await client.post(URL, json={"query": query, "language": language})


async def attach(client: AsyncClient, transaction_id: str, content: bytes = JPEG) -> None:
    response = await client.post(
        f"/api/v1/transactions/{transaction_id}/receipts",
        content=content,
        params={"file_name": "shop.jpg"},
    )
    assert response.status_code == HTTPStatus.CREATED, response.text


def prompt(ai: FakeAi) -> str:
    message = ai.calls[-1].messages[0]
    assert isinstance(message, UserMessage)
    return message.text


async def test_finds_what_the_model_picks(ready: AsyncClient, ai: FakeAi, book: Book) -> None:
    await spend(ready, book.bank, book.rent, 100_000, DAY, payee="Landlord")
    shop = await spend(ready, book.bank, book.food, 4_900, DAY, payee="Headphones shop")
    ai.will_return({"transactions": [1, 1, 99, -3], "help": [4]})

    response = await search(ready)

    assert response.status_code == HTTPStatus.OK, response.text
    found = response.json()
    # The one with the same word is first in the list the model gets.
    assert [item["id"] for item in found["transactions"]] == [shop["id"]]
    assert [item["title"] for item in found["help_articles"]] == ["Attach a receipt"]
    assert found["is_index_complete"] is True
    assert (await ready.get("/api/v1/ai/status")).json()["used_today"] == 1


async def test_only_new_and_changed_transactions_are_embedded_again(
    ready: AsyncClient, ai: FakeAi, book: Book
) -> None:
    first = await spend(ready, book.bank, book.food, 4_900, DAY, payee="Shop")
    for _ in range(2):
        ai.will_return(NOTHING)
        await search(ready)
    assert len([text for text in ai.embedded if text.startswith("title")]) == 1

    await ready.patch(f"/api/v1/transactions/{first['id']}", json={"note": "for the kitchen"})
    ai.will_return(NOTHING)
    await search(ready)

    documents = [text for text in ai.embedded if text.startswith("title")]
    assert len(documents) == 2
    assert "for the kitchen" in documents[-1]


async def test_says_when_transactions_still_wait_for_the_index(
    ready: AsyncClient, ai: FakeAi, book: Book, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("app.modules.semantic_search.service.MAX_INDEXED_PER_SEARCH", 1)
    for payee in ("One", "Two"):
        await spend(ready, book.bank, book.food, 4_900, DAY, payee=payee)

    complete = []
    for _ in range(2):
        ai.will_return(NOTHING)
        complete.append((await search(ready)).json()["is_index_complete"])

    assert complete == [False, True]


async def test_finds_the_text_of_a_receipt_that_was_read(
    ready: AsyncClient, ai: FakeAi, book: Book
) -> None:
    shop = await spend(ready, book.bank, book.food, 4_900, DAY, payee="Tech shop")
    ai.will_return(READING)
    await ready.post("/api/v1/entry-suggestions/receipt", content=JPEG)
    await attach(ready, shop["id"])
    ai.will_return({"transactions": [1], "help": []})

    found = (await search(ready)).json()

    assert "BLUETOOTH HEADPHONES" in prompt(ai)
    assert found["transactions"][0]["receipt_count"] == 1
    assert found["unread_receipt_count"] == 0


async def test_reads_older_receipts_when_asked(
    ready: AsyncClient, ai: FakeAi, book: Book, db_session: AsyncSession
) -> None:
    shop = await spend(ready, book.bank, book.food, 4_900, DAY, payee="Tech shop")
    await attach(ready, shop["id"], JPEG)
    await attach(ready, shop["id"], PNG)
    # As for files from before the hash was stored.
    await db_session.execute(update(Receipt).values(content_sha256=None))
    await db_session.commit()
    ai.will_return(NOTHING)
    assert (await search(ready)).json()["unread_receipt_count"] == 2

    ai.will_return(READING)
    ai.will_return({"is_receipt": False})
    response = await ready.post(READINGS, json={})

    assert response.json() == {"read_count": 2, "unread_receipt_count": 0}
    ai.will_return(NOTHING)
    await search(ready)
    assert "BLUETOOTH HEADPHONES" in prompt(ai)
    # The picture that is no receipt stays refused, without asking again.
    refused = [
        await ready.post("/api/v1/entry-suggestions/receipt", content=content)
        for content in (JPEG, PNG)
    ]
    assert sorted(item.status_code for item in refused) == [200, 422]


async def test_keeps_what_was_read_before_a_failure(
    ready: AsyncClient, ai: FakeAi, book: Book
) -> None:
    shop = await spend(ready, book.bank, book.food, 4_900, DAY)
    await attach(ready, shop["id"], JPEG)
    await attach(ready, shop["id"], PNG)
    ai.will_return(READING)
    ai.will_fail(AiBusyError())

    response = await ready.post(READINGS, json={})

    assert response.json() == {"read_count": 1, "unread_receipt_count": 1}


async def test_never_searches_another_users_transactions(
    ready: AsyncClient, bob: AsyncClient, ai: FakeAi, book: Book
) -> None:
    await spend(ready, book.bank, book.food, 4_900, DAY, payee="Secret headphones")
    ai.will_return(NOTHING)
    await search(ready)
    await turn_on_ai(bob)
    ai.will_return({"transactions": [1], "help": []})

    found = (await search(bob)).json()

    assert found["transactions"] == []
    assert "Secret" not in prompt(ai)


async def test_turning_ai_off_deletes_only_your_own_index(
    ready: AsyncClient, bob: AsyncClient, ai: FakeAi, book: Book, db_session: AsyncSession
) -> None:
    await spend(ready, book.bank, book.food, 4_900, DAY)
    ai.will_return(NOTHING)
    await search(ready)
    count = select(func.count()).select_from(SearchDocument)

    await turn_on_ai(bob)
    await bob.put("/api/v1/ai/status", json={"is_enabled": False})
    assert await db_session.scalar(count) == 1
    await ready.put("/api/v1/ai/status", json={"is_enabled": False})
    assert await db_session.scalar(count) == 0
    assert await db_session.scalar(select(func.count()).select_from(ReceiptReading)) == 0


async def test_the_assistant_can_search_by_meaning(
    ready: AsyncClient, ai: FakeAi, book: Book
) -> None:
    await spend(ready, book.bank, book.food, 4_900, DAY, payee="Headphones shop")
    ai.will_call(ToolCall(name="search_by_meaning", arguments={"query": "headphones"}))
    ai.will_say("You bought them for 49.00 USD.")

    assert (await ask(ready)).status_code == HTTPStatus.OK

    results = ai.calls[-1].messages[-1]
    assert isinstance(results, ToolResults)
    assert "Headphones shop" in results.results[0].result["possible_matches"][0]


@pytest.mark.parametrize("reply", ["no JSON", '{"transactions": "all"}'])
async def test_an_unusable_answer_is_ai_failed(ready: AsyncClient, ai: FakeAi, reply: str) -> None:
    ai.will_say(reply)

    assert (await search(ready)).json()["error"]["code"] == "AI_FAILED"


@pytest.mark.parametrize(
    "body", [{}, {"query": "a"}, {"query": "x" * 201}, {"query": "shop", "language": "de"}]
)
async def test_rejects_invalid_input(ready: AsyncClient, body: dict[str, Any]) -> None:
    assert (await ready.post(URL, json=body)).status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_needs_consent_and_a_signed_in_user(
    client: AsyncClient, ada: AsyncClient, ai: FakeAi
) -> None:
    assert (await search(ada)).status_code == HTTPStatus.FORBIDDEN
    await client.post("/api/v1/auth/logout")
    assert (await search(client)).status_code == HTTPStatus.UNAUTHORIZED
    assert (await client.post(READINGS, json={})).status_code == HTTPStatus.UNAUTHORIZED
