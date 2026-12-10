"""Paying, pausing, resuming and rescheduling recurring payments: how `next_due_date` moves."""

import uuid
from datetime import date, timedelta
from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import RecurringPayment
from app.modules.transactions import service as transactions
from app.modules.transactions.errors import OccurrenceAlreadyPostedError
from tests.integration.conftest import Book, post_json
from tests.integration.recurring.conftest import RECURRING, make_payment
from tests.support.clock import FrozenClock


async def pay(client: AsyncClient, payment_id: str, body: dict[str, Any] | None = None) -> Any:
    return await post_json(client, f"{RECURRING}/{payment_id}/pay", body or {})


async def action(client: AsyncClient, payment_id: str, name: str) -> Any:
    response = await client.post(f"{RECURRING}/{payment_id}/{name}")
    assert response.status_code == HTTPStatus.OK, response.text
    return response.json()


# --- pay -------------------------------------------------------------------------------------


async def test_pay_posts_the_due_occurrence_and_moves_to_the_next(
    ada: AsyncClient, book: Book
) -> None:
    payment = await make_payment(ada, book, payee="Landlord")

    paid = await pay(ada, payment["id"])

    transaction = paid["transaction"]
    assert transaction["type"] == "expense"
    assert transaction["account_id"] == book.bank
    assert transaction["category_id"] == book.rent
    assert transaction["amount_minor"] == 1200
    assert transaction["payee"] == "Landlord"
    assert transaction["occurred_on"] == "2026-01-15"  # paid today, ahead of the 31st
    assert transaction["recurring_payment_id"] == payment["id"]
    assert transaction["occurrence_date"] == "2026-01-31"
    # The 31st falls on the last day of February, then is back on the 31st.
    assert paid["recurring_payment"]["next_due_date"] == "2026-02-28"
    assert (await pay(ada, payment["id"]))["recurring_payment"]["next_due_date"] == "2026-03-31"


async def test_pay_reduces_the_account_balance(ada: AsyncClient, book: Book) -> None:
    payment = await make_payment(ada, book)

    await pay(ada, payment["id"])

    bank = (await ada.get(f"/api/v1/accounts/{book.bank}")).json()
    assert bank["current_balance_minor"] == 100_000 - 1200


async def test_pay_can_override_the_amount_and_date(ada: AsyncClient, book: Book) -> None:
    payment = await make_payment(ada, book)

    paid = await pay(ada, payment["id"], {"amount_minor": 1350, "occurred_on": "2026-01-30"})

    assert paid["transaction"]["amount_minor"] == 1350
    assert paid["transaction"]["occurred_on"] == "2026-01-30"
    assert paid["recurring_payment"]["amount_minor"] == 1200


async def test_pay_dates_the_transaction_in_the_users_timezone(
    ada: AsyncClient, book: Book
) -> None:
    await ada.patch("/api/v1/me", json={"timezone": "Pacific/Kiritimati"})
    payment = await make_payment(ada, book)

    paid = await pay(ada, payment["id"])

    assert paid["transaction"]["occurred_on"] == "2026-01-16"


async def test_paying_the_last_occurrence_ends_the_payment(ada: AsyncClient, book: Book) -> None:
    payment = await make_payment(
        ada, book, frequency="weekly", start_date="2026-01-15", end_date="2026-01-22"
    )

    assert (await pay(ada, payment["id"]))["recurring_payment"]["next_due_date"] == "2026-01-22"
    ended = (await pay(ada, payment["id"]))["recurring_payment"]

    assert ended["status"] == "ended"
    assert ended["next_due_date"] is None
    response = await ada.post(f"{RECURRING}/{payment['id']}/pay")
    assert response.status_code == HTTPStatus.CONFLICT
    assert response.json()["error"]["code"] == "RECURRING_PAYMENT_NOT_ACTIVE"


async def test_a_paused_payment_cannot_be_paid(ada: AsyncClient, book: Book) -> None:
    payment = await make_payment(ada, book)
    await action(ada, payment["id"], "pause")

    response = await ada.post(f"{RECURRING}/{payment['id']}/pay")

    assert response.status_code == HTTPStatus.CONFLICT
    assert response.json()["error"]["code"] == "RECURRING_PAYMENT_NOT_ACTIVE"


@pytest.mark.parametrize("body", [{"amount_minor": 0}, {"occurred_on": "soon"}, {"x": 1}])
async def test_pay_rejects_invalid_bodies(
    ada: AsyncClient, book: Book, body: dict[str, Any]
) -> None:
    payment = await make_payment(ada, book)

    response = await ada.post(f"{RECURRING}/{payment['id']}/pay", json=body)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_an_occurrence_is_posted_at_most_once(
    ada: AsyncClient, book: Book, db_session: AsyncSession
) -> None:
    created = await make_payment(ada, book)
    payment = await db_session.get(RecurringPayment, uuid.UUID(created["id"]))
    assert payment is not None
    posting = {"occurrence_date": date(2026, 1, 31), "occurred_on": date(2026, 1, 31)}

    await transactions.post_occurrence(db_session, payment, amount_minor=1200, **posting)
    with pytest.raises(OccurrenceAlreadyPostedError):
        await transactions.post_occurrence(db_session, payment, amount_minor=1200, **posting)


# --- pause and resume ------------------------------------------------------------------------


async def test_pause_keeps_the_due_date_and_resume_reactivates(
    ada: AsyncClient, book: Book
) -> None:
    payment = await make_payment(ada, book)

    paused = await action(ada, payment["id"], "pause")
    resumed = await action(ada, payment["id"], "resume")

    assert paused["status"] == "paused"
    assert paused["next_due_date"] == "2026-01-31"
    assert resumed["status"] == "active"
    assert resumed["next_due_date"] == "2026-01-31"


async def test_resume_skips_what_fell_due_while_paused(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    payment = await make_payment(ada, book, frequency="weekly", start_date="2026-01-16")
    await action(ada, payment["id"], "pause")
    # Stay within the 30-day sign-in: on 4 February, the 16, 23 and 30 January dates have passed.
    clock.advance(timedelta(days=20))

    resumed = await action(ada, payment["id"], "resume")

    assert resumed["next_due_date"] == "2026-02-06"


@pytest.mark.parametrize(
    ("first", "second", "code"),
    [
        ("pause", "pause", "RECURRING_PAYMENT_NOT_ACTIVE"),
        (None, "resume", "RECURRING_PAYMENT_NOT_PAUSED"),
    ],
)
async def test_pause_and_resume_need_the_right_status(
    ada: AsyncClient, book: Book, first: str | None, second: str, code: str
) -> None:
    payment = await make_payment(ada, book)
    if first is not None:
        await action(ada, payment["id"], first)

    response = await ada.post(f"{RECURRING}/{payment['id']}/{second}")

    assert response.status_code == HTTPStatus.CONFLICT
    assert response.json()["error"]["code"] == code


# --- rescheduling ----------------------------------------------------------------------------


async def test_changing_the_schedule_recalculates_the_due_date(
    ada: AsyncClient, book: Book
) -> None:
    payment = await make_payment(ada, book, start_date="2026-01-20")

    response = await ada.patch(
        f"{RECURRING}/{payment['id']}", json={"frequency": "weekly", "start_date": "2026-01-16"}
    )

    # Weekly from the 16th (16, 23, …); the 20th was due, so the 23rd is next.
    assert response.json()["next_due_date"] == "2026-01-23"


async def test_an_earlier_end_date_ends_it_and_a_later_one_revives_it(
    ada: AsyncClient, book: Book
) -> None:
    payment = await make_payment(ada, book, start_date="2026-01-10", frequency="weekly")
    await pay(ada, payment["id"])  # paid 17 January; the 24th is next
    url = f"{RECURRING}/{payment['id']}"

    ended = (await ada.patch(url, json={"end_date": "2026-01-20"})).json()
    revived = (await ada.patch(url, json={"end_date": None})).json()

    assert (ended["status"], ended["next_due_date"]) == ("ended", None)
    assert (revived["status"], revived["next_due_date"]) == ("active", "2026-01-17")


# --- accounts and categories in use ----------------------------------------------------------


async def test_an_account_in_use_cannot_be_deleted(ada: AsyncClient, book: Book) -> None:
    await make_payment(ada, book, account_id=book.wallet)

    response = await ada.delete(f"/api/v1/accounts/{book.wallet}")

    assert response.status_code == HTTPStatus.CONFLICT
    assert response.json()["error"]["code"] == "ACCOUNT_HAS_RECURRING_PAYMENTS"


async def test_deleting_a_category_moves_its_payments(ada: AsyncClient, book: Book) -> None:
    payment = await make_payment(ada, book)
    url = f"/api/v1/categories/{book.rent}"

    refused = await ada.delete(url)
    moved = await ada.delete(url, params={"replacement_id": book.food})

    assert refused.status_code == HTTPStatus.CONFLICT
    assert refused.json()["error"]["code"] == "CATEGORY_HAS_TRANSACTIONS"
    assert moved.status_code == HTTPStatus.NO_CONTENT
    assert (await ada.get(f"{RECURRING}/{payment['id']}")).json()["category_id"] == book.food
