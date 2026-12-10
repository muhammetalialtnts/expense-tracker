"""`GET /recurring/upcoming`: unpaid occurrences in a window from today, with totals.

Today is 2026-01-15 (UTC); the default payment is a monthly 12.00 USD rent due on the 31st."""

from datetime import timedelta
from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient

from tests.integration.conftest import Book, post_json
from tests.integration.recurring.conftest import RECURRING, make_payment
from tests.support.clock import FrozenClock

UPCOMING = f"{RECURRING}/upcoming"


async def upcoming(client: AsyncClient, **params: Any) -> dict[str, Any]:
    response = await client.get(UPCOMING, params=params)
    assert response.status_code == HTTPStatus.OK, response.text
    result: dict[str, Any] = response.json()
    return result


def due_dates(result: dict[str, Any]) -> list[str]:
    return [item["due_date"] for item in result["occurrences"]]


async def test_lists_an_occurrence_with_the_payment_details(ada: AsyncClient, book: Book) -> None:
    payment = await make_payment(ada, book, payee="Landlord", auto_post=True)

    result = await upcoming(ada)

    assert result == {
        "start_date": "2026-01-15",
        "end_date": "2026-02-13",  # 30 days by default, today included
        "occurrences": [
            {
                "recurring_payment_id": payment["id"],
                "name": "Rent",
                "type": "expense",
                "account_id": book.bank,
                "category_id": book.rent,
                "amount_minor": 1200,
                "currency": "USD",
                "payee": "Landlord",
                "auto_post": True,
                "due_date": "2026-01-31",
                "is_overdue": False,
            }
        ],
        "totals": [{"currency": "USD", "expense_minor": 1200, "income_minor": 0}],
    }


async def test_empty_when_nothing_is_due(ada: AsyncClient) -> None:
    result = await upcoming(ada, days=7)

    assert result == {
        "start_date": "2026-01-15",
        "end_date": "2026-01-21",
        "occurrences": [],
        "totals": [],
    }


@pytest.mark.parametrize(("days", "expected"), [(16, []), (17, ["2026-01-31"])])
async def test_window_includes_its_last_day(
    ada: AsyncClient, book: Book, days: int, expected: list[str]
) -> None:
    await make_payment(ada, book)  # due 2026-01-31, the 17th day from today

    assert due_dates(await upcoming(ada, days=days)) == expected


async def test_window_includes_today(ada: AsyncClient, book: Book) -> None:
    await make_payment(ada, book, start_date="2026-01-15")

    result = await upcoming(ada, days=1)

    assert result["end_date"] == "2026-01-15"
    assert due_dates(result) == ["2026-01-15"]
    assert result["occurrences"][0]["is_overdue"] is False


async def test_lists_every_occurrence_of_a_payment_in_the_window(
    ada: AsyncClient, book: Book
) -> None:
    await make_payment(ada, book, frequency="weekly", start_date="2026-01-15", amount_minor=500)

    result = await upcoming(ada)

    assert due_dates(result) == [
        "2026-01-15",
        "2026-01-22",
        "2026-01-29",
        "2026-02-05",
        "2026-02-12",
    ]
    assert result["totals"] == [{"currency": "USD", "expense_minor": 2500, "income_minor": 0}]


async def test_occurrences_stop_at_the_payments_end_date(ada: AsyncClient, book: Book) -> None:
    await make_payment(ada, book, end_date="2026-02-27")

    assert due_dates(await upcoming(ada, days=90)) == ["2026-01-31"]


async def test_sorted_by_date_across_payments(ada: AsyncClient, book: Book) -> None:
    await make_payment(ada, book, name="Rent", start_date="2026-01-31")
    await make_payment(ada, book, name="Gym", start_date="2026-01-20")
    await make_payment(ada, book, name="Phone", start_date="2026-01-31")

    result = await upcoming(ada)

    assert [(item["due_date"], item["name"]) for item in result["occurrences"]] == [
        ("2026-01-20", "Gym"),
        ("2026-01-31", "Phone"),
        ("2026-01-31", "Rent"),
    ]


async def test_totals_per_currency_split_into_expense_and_income(
    ada: AsyncClient, book: Book
) -> None:
    await make_payment(ada, book, amount_minor=1200)
    await make_payment(ada, book, start_date="2026-02-01", amount_minor=300)
    await make_payment(
        ada,
        book,
        type="income",
        category_id=book.salary,
        amount_minor=9000,
        start_date="2026-02-01",
    )
    await make_payment(ada, book, account_id=book.euro, amount_minor=700)

    result = await upcoming(ada)

    assert result["totals"] == [
        {"currency": "EUR", "expense_minor": 700, "income_minor": 0},
        {"currency": "USD", "expense_minor": 1500, "income_minor": 9000},
    ]


async def test_overdue_occurrences_are_listed_and_flagged(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    await make_payment(ada, book, frequency="weekly", start_date="2026-01-15")
    clock.advance(timedelta(days=15))  # today is 2026-01-30; nothing has been paid

    result = await upcoming(ada, days=7)

    assert result["start_date"] == "2026-01-30"
    assert [(item["due_date"], item["is_overdue"]) for item in result["occurrences"]] == [
        ("2026-01-15", True),
        ("2026-01-22", True),
        ("2026-01-29", True),
        ("2026-02-05", False),
    ]
    assert result["totals"][0]["expense_minor"] == 4 * 1200


async def test_paid_occurrences_are_not_listed(ada: AsyncClient, book: Book) -> None:
    payment = await make_payment(ada, book)
    await post_json(ada, f"{RECURRING}/{payment['id']}/pay", {})

    assert due_dates(await upcoming(ada, days=60)) == ["2026-02-28"]


async def test_paused_and_ended_payments_are_excluded(ada: AsyncClient, book: Book) -> None:
    paused = await make_payment(ada, book, name="Paused")
    response = await ada.post(f"{RECURRING}/{paused['id']}/pause")
    assert response.status_code == HTTPStatus.OK
    ended = await make_payment(ada, book, name="Ended", end_date="2026-01-31")
    await post_json(ada, f"{RECURRING}/{ended['id']}/pay", {})
    await make_payment(ada, book, name="Active")

    result = await upcoming(ada, days=90)

    assert {item["name"] for item in result["occurrences"]} == {"Active"}


async def test_today_is_taken_in_the_users_timezone(ada: AsyncClient, book: Book) -> None:
    # 12:00 UTC on 15 January is already 16 January at UTC+14.
    await ada.patch("/api/v1/me", json={"timezone": "Pacific/Kiritimati"})
    await make_payment(ada, book, frequency="daily", start_date="2026-01-16")

    result = await upcoming(ada, days=2)

    assert result["start_date"] == "2026-01-16"
    assert due_dates(result) == ["2026-01-16", "2026-01-17"]


async def test_other_users_payments_are_not_listed(
    ada: AsyncClient, bob: AsyncClient, book: Book
) -> None:
    await make_payment(ada, book)

    assert (await upcoming(bob))["occurrences"] == []


async def test_requires_authentication(client: AsyncClient) -> None:
    response = await client.get(UPCOMING)

    assert response.status_code == HTTPStatus.UNAUTHORIZED
    assert response.json()["error"]["code"] == "NOT_AUTHENTICATED"


@pytest.mark.parametrize("days", ["0", "-1", "367", "abc"])
async def test_rejects_an_invalid_window(ada: AsyncClient, days: str) -> None:
    response = await ada.get(UPCOMING, params={"days": days})

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


async def test_accepts_the_longest_window(ada: AsyncClient, book: Book) -> None:
    await make_payment(ada, book)

    result = await upcoming(ada, days=366)

    assert result["end_date"] == "2027-01-15"
    assert len(result["occurrences"]) == 12  # 31 January 2026 through 31 December 2026
