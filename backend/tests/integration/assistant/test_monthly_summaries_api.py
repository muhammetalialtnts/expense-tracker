"""/assistant/monthly-summaries. Today is 2026-01-15, so January is still running."""

import json
from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient, Response

from app.modules.ai.client import UserMessage
from tests.integration.assistant.conftest import seed_two_months, spend
from tests.integration.conftest import Book, post_json
from tests.support.ai import FakeAi, turn_on_ai

SUMMARIES = "/api/v1/assistant/monthly-summaries"
TEXT = {"sentences": ["You spent 250.00 USD so far.", "Food went up."]}


@pytest.fixture
async def ready(ada: AsyncClient, ai: FakeAi, book: Book) -> AsyncClient:
    await turn_on_ai(ada)
    await seed_two_months(ada, book)
    return ada


async def write(client: AsyncClient, month: str = "2026-01", language: str = "en") -> Response:
    return await client.post(SUMMARIES, json={"month": month, "language": language})


async def read(client: AsyncClient, month: str = "2026-01", language: str = "en") -> Any:
    response = await client.get(SUMMARIES, params={"month": month, "language": language})
    assert response.status_code == HTTPStatus.OK, response.text
    return response.json()


def facts_sent(ai: FakeAi) -> dict[str, Any]:
    message = ai.calls[-1].messages[0]
    assert isinstance(message, UserMessage)
    facts: dict[str, Any] = json.loads(message.text)
    return facts


async def test_writes_a_summary_and_remembers_it(ready: AsyncClient, ai: FakeAi) -> None:
    assert await read(ready) is None
    ai.will_return(TEXT)

    response = await write(ready)

    assert response.status_code == HTTPStatus.OK, response.text
    assert response.json() == {
        "month": "2026-01",
        "language": "en",
        "text": "You spent 250.00 USD so far. Food went up.",
        "created_at": "2026-01-15T12:00:00Z",
    }
    assert await read(ready) == response.json()
    assert await read(ready, language="tr") is None
    assert (await ready.get("/api/v1/ai/status")).json()["used_today"] == 1


async def test_a_running_month_is_compared_with_the_same_days(
    ready: AsyncClient, ai: FakeAi, book: Book
) -> None:
    await spend(ready, book.bank, book.food, 7_700, "2025-12-28", payee="After the 15th")
    ai.will_return(TEXT)

    await write(ready)

    facts = facts_sent(ai)
    assert facts["is_month_still_running"] is True
    assert facts["compared_with"] == {"from": "2025-12-01", "to": "2025-12-15"}
    dollars = next(item for item in facts["currencies"] if item["currency"] == "USD")
    assert dollars["expense"] == "250.00 USD"
    assert dollars["previous_expense"] == "1100.00 USD"
    assert dollars["expense_change"] == "-850.00 USD"
    assert dollars["biggest_expense_category_changes"][0]["change"] == "-1000.00 USD"
    assert dollars["biggest_expenses"][0]["payee"] == "SuperMart"
    assert any(item["currency"] == "EUR" for item in facts["currencies"])
    assert "ada@example.com" not in json.dumps(facts)


async def test_a_finished_month_is_compared_with_the_whole_month_before(
    ready: AsyncClient, ai: FakeAi
) -> None:
    ai.will_return({"sentences": ["You spent 1,100.00 USD."]})

    assert (await write(ready, "2025-12")).status_code == HTTPStatus.OK

    facts = facts_sent(ai)
    assert facts["is_month_still_running"] is False
    assert facts["compared_with"] == {"from": "2025-11-01", "to": "2025-11-30"}


async def test_says_which_budgets_are_over(ready: AsyncClient, ai: FakeAi, book: Book) -> None:
    budget = {"category_id": book.food, "month": "2026-01", "amount_minor": 20_000}
    await post_json(ready, "/api/v1/budgets", {**budget, "currency": "USD"})
    ai.will_return(TEXT)

    await write(ready)

    assert facts_sent(ai)["budgets_over_limit"][0]["over_by"] == "50.00 USD"


async def test_writing_again_replaces_it(ready: AsyncClient, ai: FakeAi) -> None:
    ai.will_return(TEXT)
    await write(ready)
    ai.will_return({"sentences": ["Something new."]})

    assert (await write(ready)).json()["text"] == "Something new."
    assert (await read(ready))["text"] == "Something new."


async def test_a_wrong_amount_is_corrected_or_refused(ready: AsyncClient, ai: FakeAi) -> None:
    wrong = {"sentences": ["You spent 999.00 USD."]}
    ai.will_return(wrong)
    ai.will_return(TEXT)
    assert (await write(ready)).json()["text"].startswith("You spent 250.00 USD")

    ai.will_return(wrong)
    ai.will_return(wrong)
    failed = await write(ready)
    assert failed.status_code == HTTPStatus.BAD_GATEWAY
    assert (await read(ready))["text"].startswith("You spent 250.00 USD")


@pytest.mark.parametrize("reply", ["no JSON", "{}", '{"sentences": []}', '{"sentences": [""]}'])
async def test_an_unusable_answer_is_ai_failed(ready: AsyncClient, ai: FakeAi, reply: str) -> None:
    ai.will_say(reply)

    assert (await write(ready)).json()["error"]["code"] == "AI_FAILED"


@pytest.mark.parametrize(
    ("month", "code"),
    [("2026-02", "SUMMARY_MONTH_IN_FUTURE"), ("2025-03", "NOTHING_TO_SUMMARIZE")],
)
async def test_months_without_anything_to_say_cost_nothing(
    ready: AsyncClient, ai: FakeAi, month: str, code: str
) -> None:
    response = await write(ready, month)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == code
    assert ai.calls == []
    assert (await ready.get("/api/v1/ai/status")).json()["used_today"] == 0


@pytest.mark.parametrize(
    "body", [{}, {"month": "2026-13", "language": "en"}, {"month": "2026-01", "language": "de"}]
)
async def test_rejects_invalid_input(ready: AsyncClient, body: dict[str, str]) -> None:
    assert (await ready.post(SUMMARIES, json=body)).status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert (await ready.get(SUMMARIES, params=body)).status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_turning_ai_off_deletes_only_your_own_summaries(
    ready: AsyncClient, bob: AsyncClient, ai: FakeAi
) -> None:
    ai.will_return(TEXT)
    await write(ready)
    assert await read(bob) is None

    await turn_on_ai(bob)
    await bob.put("/api/v1/ai/status", json={"is_enabled": False})
    assert await read(ready) is not None

    await ready.put("/api/v1/ai/status", json={"is_enabled": False})
    assert await read(ready) is None


async def test_needs_consent_and_a_signed_in_user(
    client: AsyncClient, ai: FakeAi, book: Book
) -> None:
    await seed_two_months(client, book)
    refused = await write(client)
    assert refused.status_code == HTTPStatus.FORBIDDEN
    await client.post("/api/v1/auth/logout")
    assert (await write(client)).status_code == HTTPStatus.UNAUTHORIZED
    assert (
        await client.get(SUMMARIES, params={"month": "2026-01", "language": "en"})
    ).status_code == HTTPStatus.UNAUTHORIZED
