"""Create, read, list, update and delete recurring payments, and keep users apart."""

from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient

from tests.integration.conftest import Book, post_json
from tests.integration.recurring.conftest import RECURRING, make_payment, payment_body

# --- create ----------------------------------------------------------------------------------


async def test_create_returns_the_payment_due_on_its_start_date(
    ada: AsyncClient, book: Book
) -> None:
    payment = await make_payment(ada, book, payee="Landlord", interval=2, auto_post=True)

    assert payment | {"id": "-", "created_at": "-", "updated_at": "-"} == {
        "id": "-",
        "name": "Rent",
        "type": "expense",
        "account_id": book.bank,
        "category_id": book.rent,
        "amount_minor": 1200,
        "currency": "USD",
        "payee": "Landlord",
        "frequency": "monthly",
        "interval": 2,
        "start_date": "2026-01-31",
        "end_date": None,
        "next_due_date": "2026-01-31",
        "last_payment": None,
        "is_subscription": False,
        "catalogue_service_id": None,
        "catalogue_plan_id": None,
        "auto_post": True,
        "status": "active",
        "created_at": "-",
        "updated_at": "-",
    }


async def test_create_in_the_past_is_first_due_from_today(ada: AsyncClient, book: Book) -> None:
    payment = await make_payment(ada, book, start_date="2025-11-10")

    # Today is 2026-01-15: the 10 January occurrence has passed, so 10 February is next.
    assert payment["next_due_date"] == "2026-02-10"


async def test_create_uses_the_currency_of_the_account(ada: AsyncClient, book: Book) -> None:
    payment = await make_payment(ada, book, account_id=book.euro)

    assert payment["currency"] == "EUR"


async def test_today_is_taken_in_the_users_timezone(ada: AsyncClient, book: Book) -> None:
    # 12:00 UTC on 15 January is already 16 January at UTC+14.
    await ada.patch("/api/v1/me", json={"timezone": "Pacific/Kiritimati"})

    payment = await make_payment(ada, book, frequency="daily", start_date="2026-01-01")

    assert payment["next_due_date"] == "2026-01-16"


@pytest.mark.parametrize(
    "overrides",
    [
        {"name": "  "},
        {"amount_minor": 0},
        {"amount_minor": 12.5},
        {"interval": 0},
        {"interval": 367},
        {"frequency": "hourly"},
        {"type": "transfer"},
        {"start_date": "2026-02-01", "end_date": "2026-01-31"},
        {"note": "not a field"},
    ],
)
async def test_create_rejects_invalid_bodies(
    ada: AsyncClient, book: Book, overrides: dict[str, Any]
) -> None:
    response = await ada.post(RECURRING, json=payment_body(book, **overrides))

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_create_rejects_a_category_of_the_other_kind(ada: AsyncClient, book: Book) -> None:
    response = await ada.post(RECURRING, json=payment_body(book, type="income"))

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "INVALID_RECURRING_PAYMENT"


async def test_create_rejects_a_schedule_that_has_already_ended(
    ada: AsyncClient, book: Book
) -> None:
    body = payment_body(book, start_date="2025-06-01", end_date="2025-12-01")

    response = await ada.post(RECURRING, json=body)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "INVALID_RECURRING_PAYMENT"


async def test_create_rejects_another_users_account(
    ada: AsyncClient, bob: AsyncClient, book: Book
) -> None:
    bobs = await post_json(
        bob, "/api/v1/accounts", {"name": "Bob's", "type": "cash", "currency": "USD"}
    )

    response = await ada.post(RECURRING, json=payment_body(book, account_id=bobs["id"]))

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "INVALID_RECURRING_PAYMENT"


async def test_requires_sign_in(client: AsyncClient) -> None:
    assert (await client.get(RECURRING)).status_code == HTTPStatus.UNAUTHORIZED
    assert (await client.post(RECURRING, json={})).status_code == HTTPStatus.UNAUTHORIZED


# --- list and get ----------------------------------------------------------------------------


async def test_list_is_soonest_due_first_and_filters_by_status(
    ada: AsyncClient, book: Book
) -> None:
    later = await make_payment(ada, book, name="Later", start_date="2026-03-01")
    sooner = await make_payment(ada, book, name="Sooner", start_date="2026-02-01")
    paused = await make_payment(ada, book, name="Paused", start_date="2026-04-01")
    await ada.post(f"{RECURRING}/{paused['id']}/pause")

    everything = (await ada.get(RECURRING)).json()
    only_paused = (await ada.get(RECURRING, params={"status": "paused"})).json()

    assert [p["id"] for p in everything["data"]] == [sooner["id"], later["id"], paused["id"]]
    assert everything["meta"]["total"] == 3
    assert [p["id"] for p in only_paused["data"]] == [paused["id"]]


async def test_get_returns_the_payment(ada: AsyncClient, book: Book) -> None:
    payment = await make_payment(ada, book)

    response = await ada.get(f"{RECURRING}/{payment['id']}")

    assert response.status_code == HTTPStatus.OK
    assert response.json() == payment


@pytest.mark.parametrize(
    ("method", "suffix", "body"),
    [
        ("GET", "", None),
        ("PATCH", "", {"name": "Mine now"}),
        ("DELETE", "", None),
        ("POST", "/pause", None),
        ("POST", "/resume", None),
        ("POST", "/pay", None),
    ],
)
async def test_another_users_payment_is_not_found(
    ada: AsyncClient,
    bob: AsyncClient,
    book: Book,
    method: str,
    suffix: str,
    body: dict[str, Any] | None,
) -> None:
    payment = await make_payment(ada, book)

    response = await bob.request(method, f"{RECURRING}/{payment['id']}{suffix}", json=body)

    assert response.status_code == HTTPStatus.NOT_FOUND
    assert response.json()["error"]["code"] == "RECURRING_PAYMENT_NOT_FOUND"
    assert (await ada.get(f"{RECURRING}/{payment['id']}")).json() == payment


# --- update ----------------------------------------------------------------------------------


async def test_update_changes_only_the_fields_sent(ada: AsyncClient, book: Book) -> None:
    payment = await make_payment(ada, book, payee="Landlord")

    response = await ada.patch(
        f"{RECURRING}/{payment['id']}",
        json={"name": "Flat rent", "amount_minor": 1500, "payee": None, "account_id": book.euro},
    )

    assert response.status_code == HTTPStatus.OK
    updated = response.json()
    assert updated["name"] == "Flat rent"
    assert updated["amount_minor"] == 1500
    assert updated["payee"] is None
    assert updated["currency"] == "EUR"
    assert updated["next_due_date"] == payment["next_due_date"]


@pytest.mark.parametrize(
    "body",
    [{"name": None}, {"frequency": None}, {"interval": 0}, {"type": "income"}],
)
async def test_update_rejects_invalid_bodies(
    ada: AsyncClient, book: Book, body: dict[str, Any]
) -> None:
    payment = await make_payment(ada, book)

    response = await ada.patch(f"{RECURRING}/{payment['id']}", json=body)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_update_rejects_a_category_of_the_other_kind(ada: AsyncClient, book: Book) -> None:
    payment = await make_payment(ada, book)

    response = await ada.patch(f"{RECURRING}/{payment['id']}", json={"category_id": book.salary})

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "INVALID_RECURRING_PAYMENT"


async def test_update_rejects_an_end_date_before_the_start(ada: AsyncClient, book: Book) -> None:
    payment = await make_payment(ada, book)

    response = await ada.patch(f"{RECURRING}/{payment['id']}", json={"end_date": "2026-01-01"})

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "INVALID_RECURRING_PAYMENT"


# --- delete ----------------------------------------------------------------------------------


async def test_delete_keeps_the_transactions_it_posted(ada: AsyncClient, book: Book) -> None:
    payment = await make_payment(ada, book)
    paid = await post_json(ada, f"{RECURRING}/{payment['id']}/pay", {})

    response = await ada.delete(f"{RECURRING}/{payment['id']}")

    assert response.status_code == HTTPStatus.NO_CONTENT
    assert (await ada.get(f"{RECURRING}/{payment['id']}")).status_code == HTTPStatus.NOT_FOUND
    transaction = (await ada.get(f"/api/v1/transactions/{paid['transaction']['id']}")).json()
    assert transaction["recurring_payment_id"] is None
    assert transaction["occurrence_date"] == "2026-01-31"
