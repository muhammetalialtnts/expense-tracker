"""What a budget has spent: month bounds, subcategories, currency, rollover and the month list."""

from datetime import timedelta
from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient

from tests.integration.budgets.conftest import BUDGETS, TRANSACTIONS, make_budget, spend
from tests.integration.conftest import Book, post_json
from tests.support.clock import FrozenClock


async def _budget(client: AsyncClient, budget: dict[str, Any]) -> dict[str, Any]:
    response = await client.get(f"{BUDGETS}/{budget['id']}")
    assert response.status_code == HTTPStatus.OK, response.text
    result: dict[str, Any] = response.json()
    return result


async def test_a_category_with_no_transactions_has_spent_nothing(
    ada: AsyncClient, book: Book
) -> None:
    await spend(ada, book.wallet, book.rent, 9_999, "2026-01-10")

    budget = await _budget(ada, await make_budget(ada, book))

    assert budget["spent_minor"] == 0
    assert budget["remaining_minor"] == 10_000
    assert budget["percent_used"] == 0


async def test_only_expenses_dated_inside_the_month_count(ada: AsyncClient, book: Book) -> None:
    await spend(ada, book.wallet, book.food, 1, "2025-12-31")
    await spend(ada, book.wallet, book.food, 100, "2026-01-01")
    await spend(ada, book.bank, book.food, 2_000, "2026-01-31")
    await spend(ada, book.wallet, book.food, 4, "2026-02-01")

    budget = await _budget(ada, await make_budget(ada, book))

    assert budget["spent_minor"] == 2_100
    assert budget["remaining_minor"] == 7_900
    assert budget["percent_used"] == 21


async def test_subcategory_spending_counts_toward_the_parent(ada: AsyncClient, book: Book) -> None:
    coffee = await post_json(
        ada,
        "/api/v1/categories",
        {
            "name": "Coffee",
            "kind": "expense",
            "color": "#7c2d12",
            "icon": "coffee",
            "parent_id": book.food,
        },
    )
    await spend(ada, book.wallet, book.food, 1_000, "2026-01-05")
    await spend(ada, book.wallet, coffee["id"], 450, "2026-01-06")
    food = await make_budget(ada, book)
    coffee_budget = await make_budget(ada, book, category_id=coffee["id"], amount_minor=1_000)

    assert (await _budget(ada, food))["spent_minor"] == 1_450
    assert (await _budget(ada, coffee_budget))["spent_minor"] == 450


async def test_only_expenses_in_the_budget_currency_count(ada: AsyncClient, book: Book) -> None:
    for category in (book.food, book.rent):
        await spend(ada, book.wallet, category, 1_000, "2026-01-05")
        await spend(ada, book.euro, category, 3_000, "2026-01-05")

    usd = await _budget(ada, await make_budget(ada, book))
    eur = await _budget(ada, await make_budget(ada, book, category_id=book.rent, currency="EUR"))

    assert usd["spent_minor"] == 1_000
    assert eur["spent_minor"] == 3_000


async def test_income_and_transfers_do_not_count(ada: AsyncClient, book: Book) -> None:
    await post_json(
        ada,
        TRANSACTIONS,
        {
            "type": "income",
            "account_id": book.bank,
            "category_id": book.salary,
            "amount_minor": 50_000,
            "occurred_on": "2026-01-05",
        },
    )
    await post_json(
        ada,
        TRANSACTIONS,
        {
            "type": "transfer",
            "account_id": book.bank,
            "to_account_id": book.wallet,
            "amount_minor": 7_000,
            "occurred_on": "2026-01-05",
        },
    )

    budget = await _budget(ada, await make_budget(ada, book))

    assert budget["spent_minor"] == 0


async def test_overspending_goes_past_100_percent(ada: AsyncClient, book: Book) -> None:
    await spend(ada, book.wallet, book.food, 15_050, "2026-01-05")

    budget = await _budget(ada, await make_budget(ada, book))

    assert budget["remaining_minor"] == -5_050
    assert budget["percent_used"] == 150


async def test_other_users_spending_does_not_count(
    ada: AsyncClient, bob: AsyncClient, book: Book
) -> None:
    bobs_wallet = await post_json(
        bob, "/api/v1/accounts", {"name": "Wallet", "type": "cash", "currency": "USD"}
    )
    categories = (await bob.get("/api/v1/categories", params={"page_size": 100})).json()["data"]
    bobs_food = next(c["id"] for c in categories if c["name"] == "Food")
    await spend(bob, bobs_wallet["id"], bobs_food, 5_000, "2026-01-05")

    budget = await _budget(ada, await make_budget(ada, book))

    assert budget["spent_minor"] == 0


# --- rollover --------------------------------------------------------------------------------


async def test_rollover_adds_last_months_unspent_amount(ada: AsyncClient, book: Book) -> None:
    await make_budget(ada, book, month="2025-12")
    await spend(ada, book.wallet, book.food, 4_000, "2025-12-20")
    await spend(ada, book.wallet, book.food, 8_000, "2026-01-05")

    budget = await _budget(ada, await make_budget(ada, book, rollover=True))

    assert budget["carried_over_minor"] == 6_000
    assert budget["remaining_minor"] == 8_000
    assert budget["percent_used"] == 50


async def test_without_rollover_nothing_carries_over(ada: AsyncClient, book: Book) -> None:
    await make_budget(ada, book, month="2025-12")

    budget = await make_budget(ada, book)

    assert budget["carried_over_minor"] == 0
    assert budget["remaining_minor"] == 10_000


async def test_overspending_last_month_does_not_shrink_this_month(
    ada: AsyncClient, book: Book
) -> None:
    await make_budget(ada, book, month="2025-12")
    await spend(ada, book.wallet, book.food, 12_000, "2025-12-20")

    budget = await make_budget(ada, book, rollover=True)

    assert budget["carried_over_minor"] == 0


async def test_rollover_needs_last_months_budget_in_the_same_currency(
    ada: AsyncClient, book: Book
) -> None:
    await make_budget(ada, book, month="2025-12", currency="EUR")
    no_previous = await make_budget(ada, book, category_id=book.rent, rollover=True)

    budget = await make_budget(ada, book, rollover=True)

    assert budget["carried_over_minor"] == 0
    assert no_previous["carried_over_minor"] == 0


async def test_rollover_does_not_chain_past_one_month(ada: AsyncClient, book: Book) -> None:
    await make_budget(ada, book, month="2025-11")
    await make_budget(ada, book, month="2025-12", amount_minor=1_000, rollover=True)

    budget = await make_budget(ada, book, rollover=True)

    assert budget["carried_over_minor"] == 1_000


# --- the month list --------------------------------------------------------------------------


async def test_list_returns_one_months_budgets_by_category_name(
    ada: AsyncClient, book: Book
) -> None:
    rent = await make_budget(ada, book, category_id=book.rent, month="2026-02")
    food = await make_budget(ada, book, month="2026-02")
    await make_budget(ada, book, month="2026-01")
    await spend(ada, book.wallet, book.food, 2_500, "2026-02-14")

    response = await ada.get(BUDGETS, params={"month": "2026-02"})

    assert response.status_code == HTTPStatus.OK
    body = response.json()
    assert [b["id"] for b in body["data"]] == [food["id"], rent["id"]]
    assert body["data"][0]["spent_minor"] == 2_500
    assert body["meta"] == {"page": 1, "page_size": 50, "total": 2}


async def test_list_defaults_to_the_current_month(ada: AsyncClient, book: Book) -> None:
    january = await make_budget(ada, book)
    await make_budget(ada, book, month="2026-02")

    response = await ada.get(BUDGETS)

    assert [b["id"] for b in response.json()["data"]] == [january["id"]]


async def test_the_current_month_is_taken_in_the_users_timezone(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    await make_budget(ada, book)
    february = await make_budget(ada, book, month="2026-02")
    await ada.patch("/api/v1/me", json={"timezone": "Europe/Istanbul"})
    # 2026-01-31 21:30 UTC is already 00:30 on 1 February in Istanbul (UTC+3).
    clock.advance(timedelta(days=16, hours=9, minutes=30))

    response = await ada.get(BUDGETS)

    assert [b["id"] for b in response.json()["data"]] == [february["id"]]


async def test_list_pages(ada: AsyncClient, book: Book) -> None:
    await make_budget(ada, book)
    rent = await make_budget(ada, book, category_id=book.rent)

    response = await ada.get(BUDGETS, params={"month": "2026-01", "page": 2, "page_size": 1})

    assert [b["id"] for b in response.json()["data"]] == [rent["id"]]
    assert response.json()["meta"] == {"page": 2, "page_size": 1, "total": 2}


@pytest.mark.parametrize("month", ["2026-00", "26-01", "2026-01-15", "january"])
async def test_list_rejects_invalid_months(ada: AsyncClient, month: str) -> None:
    response = await ada.get(BUDGETS, params={"month": month})

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
