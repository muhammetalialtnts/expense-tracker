"""What each tool gives the model, and that it can never be someone else's data."""

import json
from datetime import timedelta
from typing import Any
from zoneinfo import ZoneInfo

import pytest
from fastapi import FastAPI
from httpx import AsyncClient

from app.modules.assistant.tools_products import OLD_PRICE
from app.modules.products.shop_reader import ShopReader
from tests.integration.assistant.conftest import call_tool, seed_two_months, spend
from tests.integration.conftest import Book, post_json
from tests.support.ai import FakeAi, turn_on_ai
from tests.support.clock import FrozenClock
from tests.support.shops import FakeShops, product, product_page

JANUARY = {"date_from": "2026-01-01", "date_to": "2026-01-31"}
DECEMBER = {"date_from": "2025-12-01", "date_to": "2025-12-31"}
PRODUCT_URL = "https://www.trendyol.com/shop/headphones-p-1"


@pytest.fixture
def shops(app: FastAPI) -> FakeShops:
    fake = FakeShops()
    app.state.shop_reader = ShopReader(fake.transport())
    return fake


@pytest.fixture
async def ready(ada: AsyncClient, ai: FakeAi, book: Book) -> AsyncClient:
    await turn_on_ai(ada)
    await seed_two_months(ada, book)
    return ada


async def test_spending_by_category_reports_each_currency_on_its_own(
    ready: AsyncClient, ai: FakeAi
) -> None:
    result = await call_tool(ready, ai, "spending_by_category", JANUARY)

    assert result["has_data"] is True
    assert result["period"] == {"from": "2026-01-01", "to": "2026-01-31"}
    by_currency = {item["currency"]: item for item in result["results"]}
    assert set(by_currency) == {"USD", "EUR"}
    assert by_currency["USD"]["total"] == "250.00 USD"
    assert by_currency["USD"]["categories"] == [
        {"category": "Food", "total": "250.00 USD", "percent_of_total": 100}
    ]
    assert by_currency["EUR"]["total"] == "40.00 EUR"


async def test_spending_can_be_converted_and_says_so(ready: AsyncClient, ai: FakeAi) -> None:
    result = await call_tool(ready, ai, "spending_by_category", {**JANUARY, "convert": True})

    assert [item["currency"] for item in result["results"]] == ["USD"]
    assert result["converted_to"] == "USD"
    assert result["left_out_for_missing_rates"] == ["EUR"]
    assert result["results"][0]["total"] == "250.00 USD"


async def test_income_totals(ready: AsyncClient, ai: FakeAi) -> None:
    result = await call_tool(ready, ai, "spending_by_category", {**JANUARY, "kind": "income"})

    assert result["results"][0]["total"] == "3000.00 USD"
    assert result["results"][0]["categories"][0]["category"] == "Salary"


async def test_a_period_without_data_says_so(ready: AsyncClient, ai: FakeAi) -> None:
    result = await call_tool(
        ready, ai, "spending_by_category", {"date_from": "2024-01-01", "date_to": "2024-01-31"}
    )

    assert result["has_data"] is False
    assert result["results"] == []


async def test_compare_periods_calculates_the_changes(ready: AsyncClient, ai: FakeAi) -> None:
    result = await call_tool(
        ready,
        ai,
        "compare_periods",
        {
            "first_from": "2025-12-01",
            "first_to": "2025-12-31",
            "second_from": "2026-01-01",
            "second_to": "2026-01-31",
            "currency": "USD",
        },
    )

    (usd,) = result["results"]
    assert usd["first_period_total"] == "1100.00 USD"
    assert usd["second_period_total"] == "250.00 USD"
    assert usd["change"] == "-850.00 USD"
    assert usd["categories"][0] == {
        "category": "Rent",
        "first_period": "1000.00 USD",
        "second_period": "0.00 USD",
        "change": "-1000.00 USD",
    }
    assert result["change_means"] == "second period minus first period"


async def test_monthly_totals(ready: AsyncClient, ai: FakeAi) -> None:
    result = await call_tool(
        ready,
        ai,
        "monthly_totals",
        {"date_from": "2025-12-01", "date_to": "2026-01-31", "currency": "USD"},
    )

    (usd,) = result["results"]
    assert usd["months"] == [
        {"month": "2025-12", "income": "0.00 USD", "expense": "1100.00 USD", "net": "-1100.00 USD"},
        {
            "month": "2026-01",
            "income": "3000.00 USD",
            "expense": "250.00 USD",
            "net": "2750.00 USD",
        },
    ]


async def test_monthly_totals_are_limited_to_two_years(ready: AsyncClient, ai: FakeAi) -> None:
    result = await call_tool(
        ready, ai, "monthly_totals", {"date_from": "2020-01-01", "date_to": "2026-01-31"}
    )

    assert "at most 24 months" in result["error"]


async def test_find_transactions_lists_a_few_and_totals_all(ready: AsyncClient, ai: FakeAi) -> None:
    result = await call_tool(
        ready,
        ai,
        "find_transactions",
        {**JANUARY, "type": "expense", "limit": 1, "order": "largest"},
    )

    assert result["matching_transactions"] == 3
    assert result["listed"] == 1
    assert result["transactions"][0]["payee"] == "SuperMart"
    assert result["transactions"][0]["category"] == "Food"
    assert result["transactions"][0]["account"] == "Bank"
    assert result["totals_of_all_matches"] == [
        {"type": "expense", "currency": "EUR", "count": 1, "total": "40.00 EUR"},
        {"type": "expense", "currency": "USD", "count": 2, "total": "250.00 USD"},
    ]


async def test_find_transactions_by_category_account_and_text(
    ready: AsyncClient, ai: FakeAi
) -> None:
    by_text = await call_tool(ready, ai, "find_transactions", {"search": "snacks"})
    by_name = await call_tool(
        ready, ai, "find_transactions", {"category": "food", "account": "wallet"}
    )

    assert [t["payee"] for t in by_text["transactions"]] == ["Corner Shop"]
    assert [t["payee"] for t in by_name["transactions"]] == ["Corner Shop"]


async def test_an_unknown_category_lists_the_users_own(ready: AsyncClient, ai: FakeAi) -> None:
    result = await call_tool(ready, ai, "find_transactions", {"category": "Yachts"})

    assert "No expense category" in result["error"]
    assert "Food" in result["error"]


async def test_budgets_of_a_month(ready: AsyncClient, ai: FakeAi, book: Book) -> None:
    await post_json(
        ready,
        "/api/v1/budgets",
        {"category_id": book.food, "month": "2026-01", "amount_minor": 20_000},
    )

    result = await call_tool(ready, ai, "budgets_of_month", {})

    assert result["month"] == "2026-01"
    assert result["budgets"] == [
        {
            "category": "Food",
            "budget": "200.00 USD",
            "carried_over_from_last_month": "0.00 USD",
            "spent": "250.00 USD",
            "remaining": "-50.00 USD",
            "percent_spent": 125,
            "is_over_budget": True,
        }
    ]


async def test_no_budgets_says_so(ready: AsyncClient, ai: FakeAi) -> None:
    result = await call_tool(ready, ai, "budgets_of_month", {"month": "2025-06-17"})

    assert result == {"month": "2025-06", "budgets": [], "has_data": False}


async def test_account_balances_total_per_currency(ready: AsyncClient, ai: FakeAi) -> None:
    result = await call_tool(ready, ai, "account_balances", {})

    balances = {item["name"]: item["balance"] for item in result["accounts"]}
    assert balances == {
        "Bank": "2700.00 USD",  # 1000.00 opening - 100.00 - 1000.00 - 200.00 + 3000.00
        "Euro": "-40.00 EUR",
        "Wallet": "-50.00 USD",
    }
    assert result["total_per_currency"] == ["-40.00 EUR", "2650.00 USD"]


async def test_savings_goals(ready: AsyncClient, ai: FakeAi) -> None:
    goal = await post_json(
        ready,
        "/api/v1/savings-goals",
        {"name": "Holiday", "target_amount_minor": 100_000, "currency": "USD"},
    )
    await post_json(ready, f"/api/v1/savings-goals/{goal['id']}/entries", {"amount_minor": 25_000})

    result = await call_tool(ready, ai, "savings_goals", {})

    assert result["goals"] == [
        {
            "name": "Holiday",
            "target": "1000.00 USD",
            "saved": "250.00 USD",
            "still_missing": "750.00 USD",
            "percent_saved": 25,
            "target_date": None,
        }
    ]


async def test_subscriptions_with_their_price_change(ready: AsyncClient, ai: FakeAi) -> None:
    lira = await post_json(
        ready, "/api/v1/accounts", {"name": "Lira", "type": "bank", "currency": "TRY"}
    )
    await post_json(
        ready,
        "/api/v1/subscriptions",
        {
            "name": "Spotify Individual",
            "service_id": "spotify",
            "plan_id": "individual",
            "account_id": lira["id"],
            "amount_minor": 11_500,
            "start_date": "2026-01-20",
        },
    )

    result = await call_tool(ready, ai, "subscriptions", {})

    (subscription,) = result["subscriptions"]
    assert subscription["name"] == "Spotify Individual"
    assert subscription["price"] == "115.00 TRY"
    assert subscription["average_monthly_cost"] == "115.00 TRY"
    assert result["monthly_totals_of_active_ones"][0]["monthly"] == "115.00 TRY"


async def test_product_prices_with_when_they_were_read(
    ready: AsyncClient, ai: FakeAi, shops: FakeShops, clock: FrozenClock
) -> None:
    await ready.patch("/api/v1/me", json={"timezone": "Europe/Istanbul"})
    shops.pages[PRODUCT_URL] = product_page(product("1000.00", name="Headphones"))
    await post_json(ready, "/api/v1/tracked-products", {"url": PRODUCT_URL})
    clock.advance(timedelta(days=1))
    shops.pages[PRODUCT_URL] = product_page(product("899.90", name="Headphones"))
    await ready.post("/api/v1/tracked-products/refresh")
    shops.requests.clear()

    result = await call_tool(ready, ai, "product_prices", {})

    read_at = f"{clock.now().astimezone(ZoneInfo('Europe/Istanbul')):%Y-%m-%d %H:%M}"
    (found,) = result["products"]
    assert found.pop("added_on")
    assert found == {
        "name": "Headphones",
        "shop": "Trendyol",
        "last_known_price": "899.90 TRY",
        "price_read_at": read_at,
        "last_attempt_failed_at": None,
        "in_stock_when_read": True,
        "price_when_added": "1000.00 TRY",
        "change_since_added": "-100.10 TRY",
        "lowest_price_seen": "899.90 TRY",
    }
    assert shops.requests == []

    shops.pages.clear()
    clock.advance(timedelta(hours=1))
    await ready.post("/api/v1/tracked-products/refresh")
    (unreadable,) = (await call_tool(ready, ai, "product_prices", {}))["products"]
    assert unreadable["last_known_price"] == "899.90 TRY"
    assert unreadable["price_read_at"] == OLD_PRICE
    assert unreadable["last_attempt_failed_at"] is not None


async def test_without_followed_products_there_is_no_price(ready: AsyncClient, ai: FakeAi) -> None:
    result = await call_tool(ready, ai, "product_prices", {})

    assert result["products"] == []
    assert result["has_data"] is False


async def test_no_tool_ever_returns_another_users_data(
    ready: AsyncClient, bob: AsyncClient, ai: FakeAi, shops: FakeShops
) -> None:
    await turn_on_ai(bob)
    bob_accounts = await post_json(
        bob, "/api/v1/accounts", {"name": "BobSecret", "type": "bank", "currency": "USD"}
    )
    categories = (await bob.get("/api/v1/categories", params={"kind": "expense"})).json()["data"]
    food = next(c["id"] for c in categories if c["name"] == "Food")
    await spend(
        bob, bob_accounts["id"], food, 999_999, "2026-01-10", payee="BobShop", note="bobnote"
    )
    await post_json(
        bob,
        "/api/v1/savings-goals",
        {"name": "BobGoal", "target_amount_minor": 5, "currency": "USD"},
    )
    await post_json(
        bob, "/api/v1/budgets", {"category_id": food, "month": "2026-01", "amount_minor": 777}
    )
    shops.pages[PRODUCT_URL] = product_page(product("100.00", name="BobGadget"))
    await post_json(bob, "/api/v1/tracked-products", {"url": PRODUCT_URL})
    calls: list[tuple[str, dict[str, Any]]] = [
        ("spending_by_category", JANUARY),
        (
            "compare_periods",
            {
                "first_from": "2025-12-01",
                "first_to": "2025-12-31",
                "second_from": "2026-01-01",
                "second_to": "2026-01-31",
            },
        ),
        ("monthly_totals", JANUARY),
        ("find_transactions", {}),
        ("find_transactions", {"search": "BobShop"}),
        ("budgets_of_month", {}),
        ("subscriptions", {}),
        ("account_balances", {}),
        ("savings_goals", {}),
        ("product_prices", {}),
    ]

    for name, arguments in calls:
        result = await call_tool(ready, ai, name, arguments)
        text = json.dumps(result)
        for secret in (
            "BobSecret",
            "BobShop",
            "bobnote",
            "BobGoal",
            "9999.99",
            "9999990",
            "7.77",
            "BobGadget",
        ):
            assert secret not in text, (name, secret)


async def test_bobs_account_and_category_names_do_not_resolve_for_ada(
    ready: AsyncClient, bob: AsyncClient, ai: FakeAi
) -> None:
    await post_json(
        bob, "/api/v1/accounts", {"name": "BobSecret", "type": "bank", "currency": "USD"}
    )

    result = await call_tool(ready, ai, "find_transactions", {"account": "BobSecret"})

    assert "No account with that name" in result["error"]
    assert "BobSecret" not in result["error"].split("accounts:")[1]


async def test_accounts_whose_names_differ_only_in_case_are_told_apart(
    ready: AsyncClient, ai: FakeAi
) -> None:
    second = {"name": "wallet", "type": "cash", "currency": "USD"}
    await post_json(ready, "/api/v1/accounts", second)

    upper = await call_tool(ready, ai, "find_transactions", {"account": "Wallet"})
    lower = await call_tool(ready, ai, "find_transactions", {"account": "wallet"})

    assert upper["matching_transactions"] == 1
    assert lower["matching_transactions"] == 0
