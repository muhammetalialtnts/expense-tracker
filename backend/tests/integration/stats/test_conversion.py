"""Statistics with `convert=true`. See conftest.py for the data: one expense is in euros, 70.00 on
Saturday 2026-01-10, when Friday's rates apply (1 EUR = 44 TRY, 1 USD = 40 TRY)."""

from datetime import date
from decimal import Decimal
from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import Date, String, literal, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.exchange import convert_minor
from app.modules.exchange_rates.repository import add_rates, converted, rates_on
from tests.integration.conftest import Book, post_json
from tests.integration.stats.conftest import STATS, TRANSACTIONS, get_stats
from tests.support.rates import rate


@pytest.fixture
async def rates(db_session: AsyncSession) -> None:
    await add_rates(
        db_session,
        [
            rate("EUR", "2026-01-09", "44"),
            rate("USD", "2026-01-09", "40"),
            rate("EUR", "2026-01-12", "50"),
            rate("USD", "2026-01-12", "40"),
            rate("JPY", "2026-01-12", "0.3158461234"),
            rate("KWD", "2026-01-12", "163.9225"),
        ],
    )
    await db_session.commit()


async def spend(client: AsyncClient, currency: str, category: str, day: str) -> None:
    account = {"name": currency, "type": "cash", "currency": currency}
    account_id = (await post_json(client, "/api/v1/accounts", account))["id"]
    expense = {
        "type": "expense",
        "account_id": account_id,
        "category_id": category,
        "amount_minor": 5_000,
        "occurred_on": day,
    }
    await post_json(client, TRANSACTIONS, expense)


def _totals(body: dict[str, Any]) -> list[tuple[str, int]]:
    return [(category["name"], category["total_minor"]) for category in body["categories"]]


@pytest.mark.usefixtures("rates", "seeded")
async def test_summary_uses_the_rate_of_the_transactions_day(ada: AsyncClient) -> None:
    summary = await get_stats(ada, "summary", convert=True)

    assert summary["currency"] == "USD"
    assert summary["income_minor"] == 325_000
    assert summary["expense_minor"] == 135_000 + 7_700
    assert summary["previous"]["expense_minor"] == 23_000
    assert summary["conversion"] == {"rate_date": "2026-01-12", "missing_currencies": []}


@pytest.mark.usefixtures("rates", "seeded")
async def test_nothing_is_converted_unless_asked(ada: AsyncClient) -> None:
    summary = await get_stats(ada, "summary")

    assert summary["expense_minor"] == 135_000
    assert summary["conversion"] is None


@pytest.mark.usefixtures("rates", "seeded")
async def test_categories_and_timeseries_are_converted(ada: AsyncClient) -> None:
    categories = await get_stats(ada, "by-category", convert=True)
    series = await get_stats(ada, "timeseries", convert=True, interval="month")

    assert _totals(categories) == [("Rent", 120_000), ("Food", 15_000 + 7_700)]
    assert [point["expense_minor"] for point in series["points"]] == [142_700]


@pytest.mark.usefixtures("rates", "seeded")
async def test_balances_follow_the_rate_of_each_day(ada: AsyncClient) -> None:
    days = {"date_from": "2026-01-09", "date_to": "2026-01-13"}
    dollars = await get_stats(ada, "balance-history", **days)
    everything = await get_stats(ada, "balance-history", convert=True, **days)

    euros = [
        total["balance_minor"] - usd["balance_minor"]
        for total, usd in zip(everything["points"], dollars["points"], strict=True)
    ]
    assert euros == [0, -7_700, -7_700, -8_750, -8_750]
    assert [point["day"] for point in everything["points"]] == [
        point["day"] for point in dollars["points"]
    ]
    assert everything["conversion"]["missing_currencies"] == []


@pytest.mark.usefixtures("rates")
async def test_currencies_without_a_rate_are_left_out_and_named(
    ada: AsyncClient, seeded: Book
) -> None:
    await spend(ada, "BRL", seeded.rent, "2026-01-13")

    summary = await get_stats(ada, "summary", convert=True)
    categories = await get_stats(ada, "by-category", convert=True)
    balances = await get_stats(
        ada, "balance-history", convert=True, date_from="2026-01-12", date_to="2026-01-13"
    )

    assert summary["expense_minor"] == 142_700
    assert _totals(categories)[0] == ("Rent", 120_000)
    for body in (summary, categories, balances):
        assert body["conversion"]["missing_currencies"] == ["BRL"]


@pytest.mark.usefixtures("seeded")
async def test_without_any_rates_the_own_currency_still_counts(ada: AsyncClient) -> None:
    summary = await get_stats(ada, "summary", convert=True)
    balances = await get_stats(ada, "balance-history", convert=True)
    plain_balances = await get_stats(ada, "balance-history")

    assert summary["expense_minor"] == 135_000
    assert summary["conversion"] == {"rate_date": None, "missing_currencies": ["EUR"]}
    assert balances["points"] == plain_balances["points"]


@pytest.mark.usefixtures("rates", "seeded")
async def test_another_users_money_is_not_converted_into_the_total(bob: AsyncClient) -> None:
    summary = await get_stats(bob, "summary", convert=True)

    assert summary["expense_minor"] == 0
    assert summary["conversion"]["missing_currencies"] == []


async def test_one_accounts_balance_is_not_converted(ada: AsyncClient, book: Book) -> None:
    response = await ada.get(
        f"{STATS}/balance-history", params={"account_id": book.euro, "convert": True}
    )

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "INVALID_STATS_QUERY"


@pytest.mark.usefixtures("rates")
@pytest.mark.parametrize("amount", [1, 12_345, -12_345, 987_654_321_012])
@pytest.mark.parametrize(
    ("source", "target"),
    [("EUR", "USD"), ("EUR", "TRY"), ("TRY", "JPY"), ("JPY", "KWD"), ("KWD", "EUR")],
)
async def test_sql_and_python_conversions_agree(
    db_session: AsyncSession, amount: int, source: str, target: str
) -> None:
    day = date(2026, 1, 13)
    rates: dict[str, Decimal] = await rates_on(db_session, {source, target}, day)
    in_sql = converted(literal(amount), literal(source, String), target, literal(day, Date))

    assert await db_session.scalar(select(in_sql)) == convert_minor(
        amount, source, target, source_rate=rates[source], target_rate=rates[target]
    )
