"""The daily email. Today is 2026-01-15 (UTC) unless a test moves the clock."""

from datetime import timedelta
from http import HTTPStatus
from typing import Any

import pytest
from fastapi import FastAPI
from httpx import AsyncClient

from app.jobs.daily_email import MAX_FAILURES_IN_A_ROW, DailyEmailSummary, run_daily_email_job
from app.modules.daily_email.texts import MAX_LISTED
from tests.conftest import make_client
from tests.integration.conftest import Book, post_json
from tests.integration.recurring.conftest import make_payment
from tests.support.clock import FrozenClock
from tests.support.mail import FakeMailer
from tests.support.users import sign_up

ORIGIN = "https://app.example.com"
SETTINGS = "/api/v1/email-settings"
NOTIFICATIONS = "/api/v1/notifications"
DAY = timedelta(days=1)


@pytest.fixture
def mailer(app: FastAPI) -> FakeMailer:
    fake = FakeMailer()
    app.state.mailer = fake
    return fake


async def turn_on(client: AsyncClient, mailer: FakeMailer, language: str = "en") -> None:
    """Turn the emails on and confirm the address; the confirmation is then forgotten."""
    response = await client.put(SETTINGS, json={"is_enabled": True, "language": language})
    assert response.status_code == HTTPStatus.OK, response.text
    token = mailer.last_token("confirm")
    response = await client.post(f"{SETTINGS}/confirm", json={"token": token})
    assert response.status_code == HTTPStatus.NO_CONTENT
    mailer.sent.clear()


async def run(app: FastAPI, mailer: FakeMailer) -> DailyEmailSummary:
    return await run_daily_email_job(app.state.session_factory, mailer, app.state.clock, ORIGIN)


async def add_due_payment(client: AsyncClient, book: Book, name: str = "Rent") -> dict[str, Any]:
    return await make_payment(client, book, name=name, start_date="2026-01-15")


async def test_sends_new_notifications_once(
    app: FastAPI, ada: AsyncClient, bob: AsyncClient, book: Book, mailer: FakeMailer,
    clock: FrozenClock,
) -> None:  # fmt: skip
    await turn_on(ada, mailer)
    await turn_on(bob, mailer)
    await add_due_payment(ada, book)

    assert await run(app, mailer) == DailyEmailSummary(sent=1)
    [email] = mailer.sent
    assert email.to == "ada@example.com"
    assert email.subject == "You have a new notification in Hesapça"
    assert "Payment due: Rent" in email.text
    [stored] = (await ada.get(NOTIFICATIONS)).json()["data"]
    assert f"{ORIGIN}/notifications/{stored['id']}" in email.text
    assert stored["read_at"] is None

    clock.advance(DAY)
    assert await run(app, mailer) == DailyEmailSummary()


async def test_there_is_at_most_one_a_day(
    app: FastAPI, ada: AsyncClient, book: Book, mailer: FakeMailer, clock: FrozenClock
) -> None:
    await turn_on(ada, mailer)
    await add_due_payment(ada, book)
    await run(app, mailer)
    await add_due_payment(ada, book, "Gym")

    assert await run(app, mailer) == DailyEmailSummary()

    clock.advance(DAY)
    await run(app, mailer)
    assert "Gym" in mailer.sent[-1].text
    assert "Rent" not in mailer.sent[-1].text


async def test_only_goes_to_confirmed_addresses_with_the_switch_on(
    app: FastAPI, ada: AsyncClient, book: Book, mailer: FakeMailer
) -> None:
    await add_due_payment(ada, book)
    await ada.put(SETTINGS, json={"is_enabled": True, "language": "en"})
    token = mailer.last_token("confirm")
    assert await run(app, mailer) == DailyEmailSummary()

    await ada.post(f"{SETTINGS}/confirm", json={"token": token})
    await ada.put(SETTINGS, json={"is_enabled": False, "language": "en"})
    assert await run(app, mailer) == DailyEmailSummary()


async def test_leaves_out_what_is_old_read_or_deleted(
    app: FastAPI, ada: AsyncClient, book: Book, mailer: FakeMailer, clock: FrozenClock
) -> None:
    await add_due_payment(ada, book, "Before")
    await ada.get(NOTIFICATIONS)
    clock.advance(timedelta(minutes=1))
    await turn_on(ada, mailer)
    for name in ("Read", "Deleted", "New"):
        await add_due_payment(ada, book, name)
    ids = {n["subject"]: n["id"] for n in (await ada.get(NOTIFICATIONS)).json()["data"]}
    await ada.post(f"{NOTIFICATIONS}/{ids['Read']}/read")
    await ada.delete(f"{NOTIFICATIONS}/{ids['Deleted']}")

    await run(app, mailer)

    assert mailer.sent[0].text.count("Payment due:") == 1
    assert "Payment due: New" in mailer.sent[0].text


async def test_what_could_not_be_sent_comes_the_next_time(
    app: FastAPI, ada: AsyncClient, book: Book, mailer: FakeMailer
) -> None:
    await turn_on(ada, mailer)
    await add_due_payment(ada, book)
    mailer.is_broken = True
    assert await run(app, mailer) == DailyEmailSummary(failed=1)

    mailer.is_broken = False
    assert await run(app, mailer) == DailyEmailSummary(sent=1)
    assert "Rent" in mailer.sent[0].text


async def test_gives_up_when_the_mail_service_is_down(app: FastAPI, mailer: FakeMailer) -> None:
    for number in range(MAX_FAILURES_IN_A_ROW + 1):
        async with await make_client(app) as client:
            await sign_up(client, f"user{number}@example.com", "User")
            await turn_on(client, mailer)
            account = {"name": "Wallet", "type": "cash", "currency": "USD"}
            wallet = await post_json(client, "/api/v1/accounts", account)
            body = {
                "category": "streaming",
                "language": "en",
                "name": "Cinema club",
                "account_id": wallet["id"],
                "amount_minor": 1500,
                "frequency": "monthly",
                "start_date": "2026-01-15",
            }
            await post_json(client, "/api/v1/subscriptions", body)
    mailer.is_broken = True

    assert await run(app, mailer) == DailyEmailSummary(failed=MAX_FAILURES_IN_A_ROW)


async def test_is_in_the_chosen_language_and_safe_to_show(
    app: FastAPI, ada: AsyncClient, book: Book, mailer: FakeMailer
) -> None:
    await turn_on(ada, mailer, "tr")
    await add_due_payment(ada, book, "<b>Kira</b>")
    await add_due_payment(ada, book, "Spor")

    await run(app, mailer)

    [email] = mailer.sent
    assert email.subject == "Hesapça'da 2 yeni bildirimin var"
    assert "Ödeme günü geldi: Spor" in email.html
    assert "15 Ocak 2026" in email.html
    assert "&lt;b&gt;Kira&lt;/b&gt;" in email.html
    assert "<b>" not in email.html


async def test_a_long_list_is_cut(
    app: FastAPI, ada: AsyncClient, book: Book, mailer: FakeMailer
) -> None:
    await turn_on(ada, mailer)
    for number in range(MAX_LISTED + 2):
        await add_due_payment(ada, book, f"Payment {number}")

    await run(app, mailer)

    assert mailer.sent[0].text.count("Payment due:") == MAX_LISTED
    assert "And 2 more in the app." in mailer.sent[0].text


async def test_the_mail_apps_own_button_turns_the_emails_off(
    app: FastAPI, ada: AsyncClient, book: Book, mailer: FakeMailer
) -> None:
    await turn_on(ada, mailer)
    await add_due_payment(ada, book)
    await run(app, mailer)
    url = mailer.sent[0].unsubscribe_url
    assert url is not None

    async with await make_client(app) as mail_app:
        # What RFC 8058 says a mail app sends: a form, without cookies or an Origin.
        mail_app.headers.pop("Origin", None)
        response = await mail_app.post(
            url.removeprefix(ORIGIN), data={"List-Unsubscribe": "One-Click"}
        )

    assert response.status_code == HTTPStatus.NO_CONTENT, response.text
    assert (await ada.get(SETTINGS)).json()["is_enabled"] is False
