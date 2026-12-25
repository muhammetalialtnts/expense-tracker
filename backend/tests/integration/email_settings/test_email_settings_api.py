from datetime import timedelta
from http import HTTPStatus
from typing import Any

import pytest
from fastapi import FastAPI
from httpx import AsyncClient

from tests.conftest import make_client
from tests.support.clock import FrozenClock
from tests.support.mail import FakeMailer

URL = "/api/v1/email-settings"
OFF = {
    "is_available": True,
    "is_enabled": False,
    "is_confirmed": False,
    "has_ai_explanations": False,
}
WAITING = {**OFF, "is_enabled": True}
ON = {**WAITING, "is_confirmed": True}


@pytest.fixture
def mailer(app: FastAPI) -> FakeMailer:
    fake = FakeMailer()
    app.state.mailer = fake
    return fake


async def turn(client: AsyncClient, *, on: bool, language: str = "en") -> dict[str, Any]:
    response = await client.put(URL, json={"is_enabled": on, "language": language})
    assert response.status_code == HTTPStatus.OK, response.text
    result: dict[str, Any] = response.json()
    return result


async def status(client: AsyncClient) -> dict[str, Any]:
    result: dict[str, Any] = (await client.get(URL)).json()
    return result


async def confirm(client: AsyncClient, token: str) -> int:
    return (await client.post(f"{URL}/confirm", json={"token": token})).status_code


async def test_turning_it_on_sends_a_link_and_confirming_works_signed_out(
    app: FastAPI, ada: AsyncClient, bob: AsyncClient, mailer: FakeMailer
) -> None:
    assert await status(ada) == OFF

    assert await turn(ada, on=True) == WAITING
    [email] = mailer.sent
    assert email.to == "ada@example.com"
    assert "/email/confirm#" in email.text
    async with await make_client(app) as nobody:
        assert await confirm(nobody, mailer.last_token("confirm")) == HTTPStatus.NO_CONTENT

    assert await status(ada) == ON
    assert await status(bob) == OFF


async def test_the_email_is_in_the_chosen_language_and_leaves_out_the_name(
    ada: AsyncClient, mailer: FakeMailer
) -> None:
    await ada.patch("/api/v1/me", json={"name": "WIN MONEY"})

    await turn(ada, on=True, language="tr")

    assert mailer.sent[0].subject == "Hesapça için e-posta adresini onayla"
    assert "WIN MONEY" not in mailer.sent[0].text + mailer.sent[0].html


async def test_the_link_works_again_once_used(ada: AsyncClient, mailer: FakeMailer) -> None:
    await turn(ada, on=True)
    token = mailer.last_token("confirm")

    assert await confirm(ada, token) == HTTPStatus.NO_CONTENT
    assert await confirm(ada, token) == HTTPStatus.NO_CONTENT


async def test_an_old_or_made_up_link_confirms_nothing(
    ada: AsyncClient, mailer: FakeMailer, clock: FrozenClock
) -> None:
    await turn(ada, on=True)
    replaced = mailer.last_token("confirm")
    assert (await ada.post(f"{URL}/confirmation")).status_code == HTTPStatus.NO_CONTENT
    expired = mailer.last_token("confirm")
    assert expired != replaced

    assert await confirm(ada, replaced) == HTTPStatus.BAD_REQUEST
    clock.advance(timedelta(hours=24))
    assert await confirm(ada, expired) == HTTPStatus.BAD_REQUEST
    assert await confirm(ada, "made-up") == HTTPStatus.BAD_REQUEST

    assert await status(ada) == WAITING


async def test_the_unsubscribe_link_turns_it_off_signed_out(
    app: FastAPI, ada: AsyncClient, mailer: FakeMailer
) -> None:
    await turn(ada, on=True)
    await confirm(ada, mailer.last_token("confirm"))

    async with await make_client(app) as nobody:
        link = f"{URL}/unsubscribe/{mailer.last_token('unsubscribe')}"
        assert (await nobody.post(link)).status_code == HTTPStatus.NO_CONTENT
        unknown = await nobody.post(f"{URL}/unsubscribe/made-up")

    assert unknown.status_code == HTTPStatus.NOT_FOUND
    assert await status(ada) == {**ON, "is_enabled": False}


async def test_a_confirmed_address_is_not_asked_again(ada: AsyncClient, mailer: FakeMailer) -> None:
    await turn(ada, on=True)
    await confirm(ada, mailer.last_token("confirm"))
    await turn(ada, on=False)

    assert await turn(ada, on=True, language="tr") == ON

    assert len(mailer.sent) == 1
    again = await ada.post(f"{URL}/confirmation")
    assert again.json()["error"]["code"] == "CONFIRMATION_NOT_NEEDED"


async def test_nothing_is_saved_when_the_email_cannot_be_sent(
    ada: AsyncClient, mailer: FakeMailer
) -> None:
    mailer.is_broken = True

    response = await ada.put(URL, json={"is_enabled": True, "language": "en"})

    assert response.status_code == HTTPStatus.SERVICE_UNAVAILABLE
    assert response.json()["error"]["code"] == "EMAIL_FAILED"
    assert await status(ada) == OFF


async def test_only_a_few_confirmations_per_hour(
    ada: AsyncClient, bob: AsyncClient, mailer: FakeMailer
) -> None:
    await turn(ada, on=True)
    for _ in range(4):
        await ada.post(f"{URL}/confirmation")

    refused = await ada.post(f"{URL}/confirmation")

    assert refused.status_code == HTTPStatus.TOO_MANY_REQUESTS
    assert len(mailer.sent) == 5
    assert await turn(bob, on=True) == WAITING


async def test_a_server_without_email_only_lets_people_turn_it_off(
    app: FastAPI, ada: AsyncClient, mailer: FakeMailer
) -> None:
    await turn(ada, on=True)
    app.state.mailer = None

    refused = await ada.put(URL, json={"is_enabled": True, "language": "en"})
    assert refused.json()["error"]["code"] == "EMAIL_UNAVAILABLE"
    assert await turn(ada, on=False) == {**OFF, "is_available": False}


@pytest.mark.parametrize(
    "body", [{"is_enabled": True}, {"is_enabled": True, "language": "de"}, {"language": "en"}]
)
async def test_rejects_incomplete_settings(ada: AsyncClient, body: dict[str, Any]) -> None:
    assert (await ada.put(URL, json=body)).status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_the_settings_need_a_signed_in_user(client: AsyncClient) -> None:
    body = {"is_enabled": True, "language": "en"}
    assert (await client.get(URL)).status_code == HTTPStatus.UNAUTHORIZED
    assert (await client.put(URL, json=body)).status_code == HTTPStatus.UNAUTHORIZED
    assert (await client.post(f"{URL}/confirmation")).status_code == HTTPStatus.UNAUTHORIZED
