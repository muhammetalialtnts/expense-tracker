"""`POST /entry-suggestions/receipt`."""

import hashlib
from http import HTTPStatus

import pytest
from fastapi import FastAPI
from httpx import AsyncClient, Response
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AiUsage, ReceiptReading
from app.modules.ai.client import InlineFile, UserMessage
from app.modules.ai.errors import AiBusyError
from tests.integration.conftest import Book
from tests.integration.receipts.conftest import JPEG, PDF, PNG
from tests.support.ai import FakeAi, turn_on_ai

URL = "/api/v1/entry-suggestions/receipt"
USAGE_QUERY = select(func.coalesce(func.sum(AiUsage.requests), 0))

RECEIPT_ANSWER = {
    "is_receipt": True,
    "text": "MIGROS\n2 x Bread 20.00\nTOTAL 45.50",
    "type": "expense",
    "amount": "45.50",
    "currency": "USD",
    "date": "2026-01-10",
    "payee": "Migros",
    "note": "Bread and milk",
    "category": "Food",
    "account": "Bank",
}


async def read(
    client: AsyncClient,
    content: bytes = JPEG,
    *,
    language: str = "en",
    content_type: str | None = "image/jpeg",
) -> Response:
    headers = {} if content_type is None else {"Content-Type": content_type}
    return await client.post(URL, content=content, params={"language": language}, headers=headers)


async def code_of(response: Response) -> str:
    code: str = response.json()["error"]["code"]
    return code


async def test_suggests_the_fields_of_a_receipt(ada: AsyncClient, book: Book, ai: FakeAi) -> None:
    await turn_on_ai(ada)
    ai.will_return(RECEIPT_ANSWER)

    response = await read(ada)

    assert response.status_code == HTTPStatus.OK, response.text
    assert response.json() == {
        "type": "expense",
        "amount_minor": 4550,
        "currency": "USD",
        "occurred_on": "2026-01-10",
        "payee": "Migros",
        "note": "Bread and milk",
        "category_id": book.food,
        "account_id": book.bank,
    }


async def test_sends_the_file_and_the_users_own_names_only(
    ada: AsyncClient, book: Book, ai: FakeAi
) -> None:
    await turn_on_ai(ada)
    ai.will_return(RECEIPT_ANSWER)

    await read(ada, PNG, language="tr", content_type=None)

    (call,) = ai.calls
    (message,) = call.messages
    assert isinstance(message, UserMessage)
    assert message.files == (InlineFile("image/png", PNG),)
    assert "Turkish" in call.instructions
    assert "Today is 2026-01-15 (Thursday)" in call.instructions
    assert "- Wallet [USD]" in call.instructions
    assert "- Groceries" not in call.instructions
    assert "ada@example.com" not in call.instructions
    assert "Ada" not in call.instructions.replace("Ada's", "")
    assert call.response_schema is not None


async def test_an_unknown_category_or_account_is_just_not_filled_in(
    ada: AsyncClient, book: Book, ai: FakeAi
) -> None:
    await turn_on_ai(ada)
    ai.will_return({**RECEIPT_ANSWER, "category": "Yachts", "account": "Offshore"})

    body = (await read(ada)).json()

    assert body["category_id"] is None
    assert body["account_id"] is None
    assert body["amount_minor"] == 4550


async def test_the_model_cannot_pick_another_users_category(
    ada: AsyncClient, bob: AsyncClient, book: Book, ai: FakeAi
) -> None:
    await turn_on_ai(bob)
    ai.will_return({**RECEIPT_ANSWER, "category": "Food"})

    body = (await read(bob)).json()

    assert body["category_id"] not in (None, book.food)
    (call,) = ai.calls
    assert "Wallet" not in call.instructions


async def test_a_picture_that_is_not_a_receipt_is_refused_and_not_kept(
    ada: AsyncClient, db_session: AsyncSession, ai: FakeAi
) -> None:
    await turn_on_ai(ada)
    ai.will_return({"is_receipt": False, "text": ""})

    response = await read(ada)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert await code_of(response) == "NOT_A_RECEIPT"
    assert await db_session.scalar(select(func.count()).select_from(ReceiptReading)) == 0


async def test_the_same_picture_is_answered_from_the_stored_reading(
    ada: AsyncClient, book: Book, db_session: AsyncSession, ai: FakeAi
) -> None:
    await turn_on_ai(ada)
    ai.will_return(RECEIPT_ANSWER)
    first = await read(ada)
    used = await db_session.scalar(USAGE_QUERY)

    second = await read(ada)

    assert second.json() == first.json()
    assert len(ai.calls) == 1
    assert await db_session.scalar(USAGE_QUERY) == used
    reading = await db_session.scalar(select(ReceiptReading))
    assert reading is not None
    assert reading.content_sha256 == hashlib.sha256(JPEG).hexdigest()
    assert reading.text.startswith("MIGROS")
    assert reading.suggestion["payee"] == "Migros"
    assert "text" not in reading.suggestion


async def test_a_stored_reading_follows_the_users_current_categories(
    ada: AsyncClient, book: Book, ai: FakeAi
) -> None:
    await turn_on_ai(ada)
    ai.will_return(RECEIPT_ANSWER)
    await read(ada)
    await ada.delete(f"/api/v1/categories/{book.food}")

    again = (await read(ada)).json()

    assert again["category_id"] is None
    assert again["payee"] == "Migros"


async def test_a_stored_reading_is_not_shared_between_users(
    ada: AsyncClient, bob: AsyncClient, book: Book, ai: FakeAi
) -> None:
    await turn_on_ai(ada)
    await turn_on_ai(bob)
    ai.will_return(RECEIPT_ANSWER)
    ai.will_return({**RECEIPT_ANSWER, "payee": "Bob's shop"})
    await read(ada)

    bobs = (await read(bob)).json()

    assert bobs["payee"] == "Bob's shop"
    assert len(ai.calls) == 2


async def test_a_reading_costs_one_use(
    ada: AsyncClient, book: Book, db_session: AsyncSession, ai: FakeAi
) -> None:
    await turn_on_ai(ada)
    ai.will_return(RECEIPT_ANSWER)

    await read(ada)

    assert await db_session.scalar(USAGE_QUERY) == 1


@pytest.mark.parametrize(
    "answer",
    [
        {"is_receipt": True, "amount": "1,250.50", "date": "tomorrow", "type": "transfer"},
        {"is_receipt": True, "amount": 4.5, "currency": ["USD"], "payee": 12},
        {"is_receipt": True},
    ],
)
async def test_bad_values_are_not_filled_in_but_the_rest_is(
    ada: AsyncClient, ai: FakeAi, answer: dict[str, object]
) -> None:
    await turn_on_ai(ada)
    ai.will_return(answer)

    response = await read(ada)

    assert response.status_code == HTTPStatus.OK
    body = response.json()
    assert body["amount_minor"] is None
    assert body["occurred_on"] is None
    assert body["type"] is None


@pytest.mark.parametrize("reply", ["not json", "[1, 2]", '"text"', '{"is_receipt": "maybe"}'])
async def test_an_unusable_answer_is_an_ai_failure(
    ada: AsyncClient, ai: FakeAi, reply: str
) -> None:
    await turn_on_ai(ada)
    ai.will_say(reply)

    response = await read(ada)

    assert response.status_code == HTTPStatus.BAD_GATEWAY
    assert await code_of(response) == "AI_FAILED"


async def test_a_busy_model_is_reported(ada: AsyncClient, ai: FakeAi) -> None:
    await turn_on_ai(ada)
    ai.will_fail(AiBusyError())

    response = await read(ada)

    assert response.status_code == HTTPStatus.SERVICE_UNAVAILABLE
    assert await code_of(response) == "AI_BUSY"


@pytest.mark.parametrize(
    ("content", "content_type", "status", "code"),
    [
        (b"", None, HTTPStatus.UNPROCESSABLE_ENTITY, "RECEIPT_EMPTY"),
        (b"just some text", None, HTTPStatus.UNSUPPORTED_MEDIA_TYPE, "RECEIPT_TYPE_NOT_SUPPORTED"),
        (
            b"GIF89a" + b"0" * 40,
            None,
            HTTPStatus.UNSUPPORTED_MEDIA_TYPE,
            "RECEIPT_TYPE_NOT_SUPPORTED",
        ),
        (JPEG, "image/png", HTTPStatus.UNSUPPORTED_MEDIA_TYPE, "RECEIPT_TYPE_NOT_SUPPORTED"),
    ],
)
async def test_files_are_checked_before_the_model_is_asked(
    ada: AsyncClient,
    db_session: AsyncSession,
    ai: FakeAi,
    content: bytes,
    content_type: str | None,
    status: int,
    code: str,
) -> None:
    await turn_on_ai(ada)

    response = await read(ada, content, content_type=content_type)

    assert response.status_code == status
    assert await code_of(response) == code
    assert ai.calls == []
    assert await db_session.scalar(USAGE_QUERY) == 0


async def test_a_pdf_is_accepted(ada: AsyncClient, ai: FakeAi) -> None:
    await turn_on_ai(ada)
    ai.will_return(RECEIPT_ANSWER)

    response = await read(ada, PDF, content_type="application/pdf")

    assert response.status_code == HTTPStatus.OK
    (message,) = ai.calls[0].messages
    assert isinstance(message, UserMessage)
    assert message.files[0].media_type == "application/pdf"


async def test_a_file_over_the_limit_is_refused(ada: AsyncClient, ai: FakeAi) -> None:
    await turn_on_ai(ada)

    response = await read(ada, JPEG + b"0" * (10 * 1024 * 1024))

    assert response.status_code == HTTPStatus.REQUEST_ENTITY_TOO_LARGE
    assert ai.calls == []


async def test_needs_ai_to_be_turned_on(ada: AsyncClient, ai: FakeAi) -> None:
    response = await read(ada)

    assert response.status_code == HTTPStatus.FORBIDDEN
    assert await code_of(response) == "AI_DISABLED"
    assert ai.calls == []


async def test_needs_the_server_to_have_a_key(app: FastAPI, ada: AsyncClient, ai: FakeAi) -> None:
    await turn_on_ai(ada)
    app.state.ai_client = None

    response = await read(ada)

    assert response.status_code == HTTPStatus.SERVICE_UNAVAILABLE
    assert await code_of(response) == "AI_UNAVAILABLE"


async def test_needs_a_signed_in_user(client: AsyncClient) -> None:
    response = await read(client)

    assert response.status_code == HTTPStatus.UNAUTHORIZED


async def test_the_limit_stops_new_readings_but_not_stored_ones(
    app: FastAPI, ada: AsyncClient, ai: FakeAi
) -> None:
    app.state.settings.ai_daily_limit = 1
    await turn_on_ai(ada)
    ai.will_return(RECEIPT_ANSWER)
    assert (await read(ada)).status_code == HTTPStatus.OK

    again = await read(ada)
    other = await read(ada, PNG, content_type=None)

    assert again.status_code == HTTPStatus.OK
    assert other.status_code == HTTPStatus.TOO_MANY_REQUESTS
    assert await code_of(other) == "AI_LIMIT_REACHED"


async def test_turning_ai_off_forgets_the_readings(
    ada: AsyncClient, book: Book, ai: FakeAi, db_session: AsyncSession
) -> None:
    await turn_on_ai(ada)
    ai.will_return(RECEIPT_ANSWER)
    await read(ada)

    await ada.put("/api/v1/ai/status", json={"is_enabled": False})

    assert await db_session.scalar(select(func.count()).select_from(ReceiptReading)) == 0


async def test_nul_characters_in_the_text_do_no_harm(
    ada: AsyncClient, book: Book, ai: FakeAi
) -> None:
    await turn_on_ai(ada)
    ai.will_return({**RECEIPT_ANSWER, "text": "MIGROS\x00", "note": "Bread\x00"})

    response = await read(ada)

    assert response.status_code == HTTPStatus.OK, response.text
    assert response.json()["note"] == "Bread"
