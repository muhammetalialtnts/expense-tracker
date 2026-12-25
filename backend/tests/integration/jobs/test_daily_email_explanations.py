"""AI explanations in the daily email. Today is 2026-01-15 (UTC)."""

from http import HTTPStatus
from typing import Any

import pytest
from fastapi import FastAPI
from httpx import AsyncClient

from app.jobs.daily_email import DailyEmailSummary, run_daily_email_job
from app.modules.ai.client import UserMessage
from app.modules.ai.errors import AiFailedError
from app.modules.daily_email.explanations import create_explainer
from tests.integration.assistant.conftest import spend
from tests.integration.budgets.conftest import make_budget
from tests.integration.conftest import Book, post_json
from tests.support.ai import FakeAi, turn_on_ai
from tests.support.mail import FakeMailer

SETTINGS = "/api/v1/email-settings"
AI_STATUS = "/api/v1/ai/status"
SENTENCE = "SuperMart with $90.00 counted most."
AI_LABEL = "AI explanation"


@pytest.fixture
def mailer(app: FastAPI) -> FakeMailer:
    fake = FakeMailer()
    app.state.mailer = fake
    return fake


async def put_settings(client: AsyncClient, **body: Any) -> dict[str, Any]:
    response = await client.put(SETTINGS, json={"is_enabled": True, "language": "en", **body})
    assert response.status_code == HTTPStatus.OK, response.text
    result: dict[str, Any] = response.json()
    return result


@pytest.fixture
async def ready(ada: AsyncClient, ai: FakeAi, book: Book, mailer: FakeMailer) -> AsyncClient:
    """Ada has emails with explanations, and spent 120.00 of her 100.00 food budget."""
    await turn_on_ai(ada)
    assert (await put_settings(ada, has_ai_explanations=True))["has_ai_explanations"] is True
    await ada.post(f"{SETTINGS}/confirm", json={"token": mailer.last_token("confirm")})
    mailer.sent.clear()
    await make_budget(ada, book)
    await spend(ada, book.bank, book.food, 9_000, "2026-01-05", payee="SuperMart")
    await spend(ada, book.bank, book.food, 3_000, "2026-01-07", payee="Bakery")
    await spend(ada, book.bank, book.food, 50_000, "2025-12-07", payee="Last month")
    await spend(ada, book.bank, book.rent, 70_000, "2026-01-02", payee="Landlord")
    return ada


async def run(app: FastAPI, mailer: FakeMailer, *, daily_limit: int = 50) -> DailyEmailSummary:
    state = app.state
    explainer = create_explainer(
        state.ai_client, state.session_factory, state.clock, daily_limit=daily_limit
    )
    return await run_daily_email_job(
        state.session_factory, mailer, state.clock, "https://app.example.com", explainer
    )


def will_explain(ai: FakeAi, sentence: str, number: int = 1) -> None:
    ai.will_return({"explanations": [{"number": number, "sentence": sentence}]})


def sent_to_ai(ai: FakeAi) -> str:
    [message] = ai.calls[-1].messages
    assert isinstance(message, UserMessage)
    return message.text


@pytest.mark.usefixtures("ready")
async def test_explains_a_budget_with_its_own_expenses(
    app: FastAPI, ai: FakeAi, mailer: FakeMailer
) -> None:
    will_explain(ai, SENTENCE)

    assert await run(app, mailer) == DailyEmailSummary(sent=1)

    facts = sent_to_ai(ai)
    assert facts.index("SuperMart") < facts.index("Bakery")
    assert "Last month" not in facts
    assert "Landlord" not in facts
    assert ai.embedded == []
    [email] = mailer.sent
    assert f"{AI_LABEL}: {SENTENCE}" in email.text
    assert SENTENCE in email.html
    assert "AI can make mistakes" in email.text


async def test_explains_a_payment_with_what_search_by_meaning_finds(
    app: FastAPI, ada: AsyncClient, ai: FakeAi, book: Book, mailer: FakeMailer
) -> None:
    await turn_on_ai(ada)
    await put_settings(ada, has_ai_explanations=True)
    await ada.post(f"{SETTINGS}/confirm", json={"token": mailer.last_token("confirm")})
    mailer.sent.clear()
    await spend(ada, book.bank, book.food, 1_500, "2025-12-17", payee="Cinema club")
    await spend(ada, book.bank, book.food, 1_400, "2024-12-17", payee="Too old")
    subscription = {
        "category": "streaming",
        "language": "en",
        "name": "Cinema club",
        "account_id": book.bank,
        "amount_minor": 1500,
        "frequency": "monthly",
        "start_date": "2026-01-17",
    }
    await post_json(ada, "/api/v1/subscriptions", subscription)
    will_explain(ai, "You last paid $15.00 on 17 December 2025.")

    await run(app, mailer)

    assert "17 December 2025" in sent_to_ai(ai)
    assert not any("Too old" in text for text in ai.embedded)
    assert "You last paid $15.00 on 17 December 2025." in mailer.sent[-1].text


@pytest.mark.usefixtures("ready")
@pytest.mark.parametrize(
    "sentence",
    ["SuperMart with $95.00 counted most.", "See https://bad.example", "Go to www.bad.example", ""],
)
async def test_leaves_out_wrong_amounts_and_links(
    app: FastAPI, ai: FakeAi, mailer: FakeMailer, sentence: str
) -> None:
    will_explain(ai, sentence)

    assert await run(app, mailer) == DailyEmailSummary(sent=1)

    assert "Budget exceeded: Food" in mailer.sent[0].text
    assert AI_LABEL not in mailer.sent[0].text
    assert "bad.example" not in mailer.sent[0].text


@pytest.mark.usefixtures("ready")
@pytest.mark.parametrize("problem", ["failed", "crashed", "not_json", "limit"])
async def test_the_email_goes_out_when_the_ai_does_not_work(
    app: FastAPI, ai: FakeAi, mailer: FakeMailer, problem: str
) -> None:
    if problem == "failed":
        ai.will_fail(AiFailedError())
    elif problem == "crashed":
        ai.will_fail(RuntimeError("broken"))
    elif problem == "not_json":
        ai.will_say("Sure!")

    summary = await run(app, mailer, daily_limit=0 if problem == "limit" else 50)

    assert summary == DailyEmailSummary(sent=1)
    assert "Budget exceeded: Food" in mailer.sent[0].text
    assert AI_LABEL not in mailer.sent[0].text


async def test_nothing_is_sent_to_the_ai_without_a_yes(
    app: FastAPI, ready: AsyncClient, ai: FakeAi, mailer: FakeMailer
) -> None:
    await put_settings(ready, has_ai_explanations=False)

    assert await run(app, mailer) == DailyEmailSummary(sent=1)

    assert ai.calls == []


async def test_turning_ai_or_the_emails_off_takes_the_yes_back(ready: AsyncClient) -> None:
    await ready.put(AI_STATUS, json={"is_enabled": False})
    await turn_on_ai(ready)
    assert (await ready.get(SETTINGS)).json()["has_ai_explanations"] is False

    await put_settings(ready, has_ai_explanations=True)
    # A client that doesn't know the setting leaves it as it is.
    assert (await put_settings(ready))["has_ai_explanations"] is True
    await put_settings(ready, is_enabled=False)
    assert (await put_settings(ready))["has_ai_explanations"] is False


async def test_needs_ai_features(ada: AsyncClient, ai: FakeAi, mailer: FakeMailer) -> None:
    response = await ada.put(
        SETTINGS, json={"is_enabled": True, "language": "en", "has_ai_explanations": True}
    )

    assert response.json()["error"]["code"] == "AI_DISABLED"
    assert mailer.sent == []
