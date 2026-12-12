"""GET /stats/summary and /stats/by-category against the fixed seed in `conftest.py`."""

from datetime import timedelta
from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient

from tests.integration.conftest import Book
from tests.integration.stats.conftest import STATS, get_stats
from tests.support.clock import FrozenClock

# --- summary ---------------------------------------------------------------------------------


async def test_summary_of_the_current_month_against_the_previous_one(
    ada: AsyncClient, seeded: Book
) -> None:
    summary = await get_stats(ada, "summary")

    assert summary == {
        "date_from": "2026-01-01",
        "date_to": "2026-01-31",
        "currency": "USD",
        "conversion": None,
        "income_minor": 325_000,
        "expense_minor": 135_000,
        "net_minor": 190_000,
        "previous": {
            "date_from": "2025-12-01",
            "date_to": "2025-12-31",
            "income_minor": 300_000,
            "expense_minor": 23_000,
            "net_minor": 277_000,
        },
        "change": {
            "income_minor": 25_000,
            "expense_minor": 112_000,
            "net_minor": -87_000,
            "income_percent": 8,  # 8.33%
            "expense_percent": 487,  # 486.96%
            "net_percent": -31,  # -31.41%
        },
    }


async def test_the_previous_period_has_the_same_length(ada: AsyncClient, seeded: Book) -> None:
    summary = await get_stats(ada, "summary", date_from="2026-01-01", date_to="2026-01-10")

    assert summary["previous"] == {
        "date_from": "2025-12-22",
        "date_to": "2025-12-31",
        "income_minor": 0,
        "expense_minor": 3_000,
        "net_minor": -3_000,
    }
    assert summary["expense_minor"] == 125_000
    assert summary["change"]["income_percent"] is None
    assert summary["change"]["expense_percent"] == 4067  # 4066.67%
    # Net went from -30.00 to +1,750.00: measured against the size of the old net.
    assert summary["change"]["net_percent"] == 5933


async def test_no_previous_data_gives_null_percentages(ada: AsyncClient, seeded: Book) -> None:
    summary = await get_stats(ada, "summary", date_from="2025-11-01", date_to="2025-11-30")

    assert summary["expense_minor"] == 99_999
    assert summary["previous"]["expense_minor"] == 0
    assert summary["change"] == {
        "income_minor": 0,
        "expense_minor": 99_999,
        "net_minor": -99_999,
        "income_percent": None,
        "expense_percent": None,
        "net_percent": None,
    }


async def test_summary_counts_only_the_requested_currency(ada: AsyncClient, seeded: Book) -> None:
    summary = await get_stats(ada, "summary", currency="eur")

    assert summary["currency"] == "EUR"
    assert (summary["income_minor"], summary["expense_minor"]) == (0, 7_000)


async def test_a_missing_end_of_the_range_defaults_to_the_current_month(
    ada: AsyncClient, seeded: Book
) -> None:
    summary = await get_stats(ada, "summary", date_from="2026-01-20")

    assert (summary["date_from"], summary["date_to"]) == ("2026-01-20", "2026-01-31")
    assert (summary["income_minor"], summary["expense_minor"]) == (25_000, 10_000)


async def test_the_current_month_is_taken_in_the_users_timezone(
    ada: AsyncClient, seeded: Book, clock: FrozenClock
) -> None:
    await ada.patch("/api/v1/me", json={"timezone": "Europe/Istanbul"})
    # 2026-01-31 21:30 UTC is already 00:30 on 1 February in Istanbul (UTC+3).
    clock.advance(timedelta(days=16, hours=9, minutes=30))

    summary = await get_stats(ada, "summary")

    assert (summary["date_from"], summary["date_to"]) == ("2026-02-01", "2026-02-28")
    assert summary["expense_minor"] == 1_000
    assert summary["previous"]["date_from"] == "2026-01-04"


# --- by category -----------------------------------------------------------------------------


def _totals(body: dict[str, Any]) -> list[tuple[str, int]]:
    return [(c["name"], c["total_minor"]) for c in body["categories"]]


async def test_expenses_by_top_level_category_largest_first(ada: AsyncClient, seeded: Book) -> None:
    body = await get_stats(ada, "by-category")

    assert _totals(body) == [("Rent", 120_000), ("Food", 15_000)]
    assert body["total_minor"] == 135_000
    assert body["kind"] == "expense"
    food = body["categories"][1]
    assert food["category_id"] == seeded.food
    assert set(food) == {"category_id", "name", "color", "icon", "total_minor"}


async def test_income_by_category(ada: AsyncClient, seeded: Book) -> None:
    body = await get_stats(ada, "by-category", kind="income")

    assert _totals(body) == [("Salary", 325_000)]


async def test_by_category_in_another_currency_and_period(ada: AsyncClient, seeded: Book) -> None:
    euro = await get_stats(ada, "by-category", currency="EUR")
    december = await get_stats(ada, "by-category", date_from="2025-12-01", date_to="2025-12-31")

    assert _totals(euro) == [("Food", 7_000)]
    assert _totals(december) == [("Food", 23_000)]


async def test_an_empty_period_has_no_categories(ada: AsyncClient, seeded: Book) -> None:
    body = await get_stats(ada, "by-category", date_from="2024-01-01", date_to="2024-01-31")

    assert body["categories"] == []
    assert body["total_minor"] == 0


# --- validation, isolation, auth -------------------------------------------------------------


@pytest.mark.parametrize(
    ("params", "code"),
    [
        ({"date_from": "2026-01-10", "date_to": "2026-01-09"}, "INVALID_STATS_QUERY"),
        ({"date_from": "2026-02-01"}, "INVALID_STATS_QUERY"),  # after this month's end
        ({"date_from": "2000-01-01", "date_to": "2026-01-01"}, "INVALID_STATS_QUERY"),
        ({"date_from": "2026-02-30"}, "VALIDATION_ERROR"),
        ({"currency": "XXX"}, "VALIDATION_ERROR"),
    ],
)
async def test_invalid_queries_are_rejected(
    ada: AsyncClient, params: dict[str, str], code: str
) -> None:
    response = await ada.get(f"{STATS}/summary", params=params)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == code


async def test_by_category_rejects_unknown_kinds(ada: AsyncClient) -> None:
    response = await ada.get(f"{STATS}/by-category", params={"kind": "transfer"})

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_another_users_data_is_never_counted(
    ada: AsyncClient, bob: AsyncClient, seeded: Book
) -> None:
    summary = await get_stats(bob, "summary")
    categories = await get_stats(bob, "by-category")

    assert (summary["income_minor"], summary["expense_minor"]) == (0, 0)
    assert summary["change"]["expense_percent"] is None
    assert categories["categories"] == []


@pytest.mark.parametrize("path", ["summary", "by-category", "timeseries", "balance-history"])
async def test_requires_authentication(client: AsyncClient, path: str) -> None:
    response = await client.get(f"{STATS}/{path}")

    assert response.status_code == HTTPStatus.UNAUTHORIZED
