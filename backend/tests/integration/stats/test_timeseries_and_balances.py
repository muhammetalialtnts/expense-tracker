"""GET /stats/timeseries and /stats/balance-history against the fixed seed in `conftest.py`."""

from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient

from tests.integration.conftest import Book, post_json
from tests.integration.stats.conftest import STATS, get_stats


def _points(body: dict[str, Any]) -> list[tuple[str, int, int]]:
    return [(p["period_start"], p["income_minor"], p["expense_minor"]) for p in body["points"]]


# --- timeseries ------------------------------------------------------------------------------


async def test_monthly_buckets(ada: AsyncClient, seeded: Book) -> None:
    body = await get_stats(
        ada, "timeseries", interval="month", date_from="2025-12-01", date_to="2026-02-28"
    )

    assert body["interval"] == "month"
    assert _points(body) == [
        ("2025-12-01", 300_000, 23_000),
        ("2026-01-01", 325_000, 135_000),
        ("2026-02-01", 0, 1_000),
    ]
    assert [p["net_minor"] for p in body["points"]] == [277_000, 190_000, -1_000]


async def test_weekly_buckets_start_on_monday_and_count_only_days_in_range(
    ada: AsyncClient, seeded: Book
) -> None:
    body = await get_stats(ada, "timeseries", interval="week")

    # January 2026 starts on a Thursday: the first bucket starts on Monday 29 December, but the
    # 30 December expense is outside the range. The transfer week (12 January) stays empty.
    assert _points(body) == [
        ("2025-12-29", 300_000, 120_000),
        ("2026-01-05", 0, 5_000),
        ("2026-01-12", 0, 0),
        ("2026-01-19", 0, 10_000),
        ("2026-01-26", 25_000, 0),
    ]


async def test_daily_buckets_include_empty_days(ada: AsyncClient, seeded: Book) -> None:
    body = await get_stats(
        ada, "timeseries", interval="day", date_from="2026-01-04", date_to="2026-01-07"
    )

    assert _points(body) == [
        ("2026-01-04", 0, 0),
        ("2026-01-05", 0, 4_500),
        ("2026-01-06", 0, 500),
        ("2026-01-07", 0, 0),
    ]


async def test_days_are_the_default_interval(ada: AsyncClient, seeded: Book) -> None:
    body = await get_stats(ada, "timeseries")

    assert body["interval"] == "day"
    assert len(body["points"]) == 31
    assert sum(p["expense_minor"] for p in body["points"]) == 135_000


async def test_an_empty_period_has_zero_buckets(ada: AsyncClient, bob: AsyncClient) -> None:
    body = await get_stats(
        bob, "timeseries", interval="month", date_from="2026-01-01", date_to="2026-03-31"
    )

    assert _points(body) == [
        ("2026-01-01", 0, 0),
        ("2026-02-01", 0, 0),
        ("2026-03-01", 0, 0),
    ]


async def test_timeseries_rejects_unknown_intervals(ada: AsyncClient) -> None:
    response = await ada.get(f"{STATS}/timeseries", params={"interval": "year"})

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


# --- balance history -------------------------------------------------------------------------


def _balances(body: dict[str, Any]) -> list[int]:
    return [p["balance_minor"] for p in body["points"]]


RANGE = {"date_from": "2026-01-04", "date_to": "2026-01-13"}


async def test_balance_of_one_account_includes_transfers(ada: AsyncClient, seeded: Book) -> None:
    body = await get_stats(ada, "balance-history", account_id=seeded.wallet, **RANGE)

    assert body["account_id"] == seeded.wallet
    assert body["currency"] == "USD"
    assert body["points"][0] == {"day": "2026-01-04", "balance_minor": -23_000}
    # -230.00 carried in, then 45.00 and 5.00 spent, then 500.00 transferred in on the 12th.
    assert _balances(body) == [-23_000, -27_500] + [-28_000] * 6 + [22_000] * 2


async def test_balance_starts_from_the_opening_balance(ada: AsyncClient, seeded: Book) -> None:
    body = await get_stats(ada, "balance-history", account_id=seeded.bank, **RANGE)

    # 1,000.00 opening - 999.99 + 3,000.00 + 3,000.00 - 1,200.00 = 4,800.01 before the range.
    assert _balances(body) == [480_001] * 8 + [430_001] * 2


async def test_balance_of_all_accounts_in_a_currency(ada: AsyncClient, seeded: Book) -> None:
    usd = await get_stats(ada, "balance-history", **RANGE)
    eur = await get_stats(ada, "balance-history", currency="EUR", **RANGE)

    assert usd["account_id"] is None
    # The transfer between two USD accounts leaves the total unchanged.
    assert _balances(usd) == [457_001, 452_501] + [452_001] * 8
    assert _balances(eur) == [0] * 6 + [-7_000] * 4


async def test_archived_accounts_count_toward_the_total(ada: AsyncClient, seeded: Book) -> None:
    await ada.patch(f"/api/v1/accounts/{seeded.bank}", json={"is_archived": True})

    usd = await get_stats(ada, "balance-history", date_from="2026-01-13", date_to="2026-01-13")

    assert _balances(usd) == [452_001]


async def test_balance_history_without_transactions(ada: AsyncClient, book: Book) -> None:
    body = await get_stats(
        ada, "balance-history", account_id=book.bank, date_from="2026-01-01", date_to="2026-01-03"
    )

    assert _balances(body) == [100_000] * 3


async def test_balance_history_of_a_user_with_no_accounts(bob: AsyncClient) -> None:
    body = await get_stats(bob, "balance-history", date_from="2026-01-01", date_to="2026-01-02")

    assert body["points"] == [
        {"day": "2026-01-01", "balance_minor": 0},
        {"day": "2026-01-02", "balance_minor": 0},
    ]


async def test_another_users_account_is_404(
    ada: AsyncClient, bob: AsyncClient, seeded: Book
) -> None:
    response = await bob.get(f"{STATS}/balance-history", params={"account_id": seeded.bank})

    assert response.status_code == HTTPStatus.NOT_FOUND
    assert response.json()["error"]["code"] == "ACCOUNT_NOT_FOUND"


async def test_other_users_accounts_never_count(
    ada: AsyncClient, bob: AsyncClient, seeded: Book
) -> None:
    await post_json(
        bob,
        "/api/v1/accounts",
        {"name": "Savings", "type": "bank", "currency": "USD", "opening_balance_minor": 1},
    )

    ada_total = await get_stats(ada, "balance-history", **RANGE)
    bob_total = await get_stats(bob, "balance-history", **RANGE)

    assert _balances(ada_total)[-1] == 452_001
    assert _balances(bob_total) == [1] * 10


@pytest.mark.parametrize("currency", ["EUR", "eur"])
async def test_an_account_with_another_currency_is_rejected(
    ada: AsyncClient, seeded: Book, currency: str
) -> None:
    response = await ada.get(
        f"{STATS}/balance-history", params={"account_id": seeded.bank, "currency": currency}
    )

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "INVALID_STATS_QUERY"


async def test_the_accounts_own_currency_may_be_given(ada: AsyncClient, seeded: Book) -> None:
    body = await get_stats(ada, "balance-history", account_id=seeded.euro, currency="EUR", **RANGE)

    assert body["currency"] == "EUR"
    assert _balances(body)[-1] == -7_000
