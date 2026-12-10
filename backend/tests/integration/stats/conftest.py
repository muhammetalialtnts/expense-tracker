"""Fixed seed data for statistics tests. Today is 2026-01-15 (UTC); Ada's currency is USD.

Accounts (from `book`): Wallet USD (opening 0), Bank USD (opening 1,000.00), Euro EUR (opening 0).

| date       | type     | account      | category | amount     |
|------------|----------|--------------|----------|------------|
| 2025-11-30 | expense  | Bank         | Rent     |   999.99   |
| 2025-12-10 | income   | Bank         | Salary   | 3,000.00   |
| 2025-12-15 | expense  | Wallet       | Food     |   200.00   |
| 2025-12-30 | expense  | Wallet       | Food     |    30.00   |
| 2026-01-01 | income   | Bank         | Salary   | 3,000.00   |
| 2026-01-01 | expense  | Bank         | Rent     | 1,200.00   |
| 2026-01-05 | expense  | Wallet       | Food     |    45.00   |
| 2026-01-06 | expense  | Wallet       | Coffee   |     5.00   |  (Coffee is under Food)
| 2026-01-10 | expense  | Euro (EUR)   | Food     |    70.00   |
| 2026-01-12 | transfer | Bank→Wallet  |          |   500.00   |
| 2026-01-20 | expense  | Bank         | Food     |   100.00   |
| 2026-01-31 | income   | Bank         | Salary   |   250.00   |
| 2026-02-01 | expense  | Wallet       | Food     |    10.00   |

USD totals: December income 300_000, expense 23_000; January income 325_000, expense 135_000.
"""

from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient

from tests.integration.conftest import Book, post_json

STATS = "/api/v1/stats"
TRANSACTIONS = "/api/v1/transactions"


def _entry(
    kind: str, account: str, category: str | None, amount: int, day: str, **extra: Any
) -> dict[str, Any]:
    body = {"type": kind, "account_id": account, "amount_minor": amount, "occurred_on": day}
    if category is not None:
        body["category_id"] = category
    return body | extra


@pytest.fixture
async def seeded(ada: AsyncClient, book: Book) -> Book:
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
    entries = [
        _entry("expense", book.bank, book.rent, 99_999, "2025-11-30"),
        _entry("income", book.bank, book.salary, 300_000, "2025-12-10"),
        _entry("expense", book.wallet, book.food, 20_000, "2025-12-15"),
        _entry("expense", book.wallet, book.food, 3_000, "2025-12-30"),
        _entry("income", book.bank, book.salary, 300_000, "2026-01-01"),
        _entry("expense", book.bank, book.rent, 120_000, "2026-01-01"),
        _entry("expense", book.wallet, book.food, 4_500, "2026-01-05"),
        _entry("expense", book.wallet, coffee["id"], 500, "2026-01-06"),
        _entry("expense", book.euro, book.food, 7_000, "2026-01-10"),
        _entry("transfer", book.bank, None, 50_000, "2026-01-12", to_account_id=book.wallet),
        _entry("expense", book.bank, book.food, 10_000, "2026-01-20"),
        _entry("income", book.bank, book.salary, 25_000, "2026-01-31"),
        _entry("expense", book.wallet, book.food, 1_000, "2026-02-01"),
    ]
    for entry in entries:
        await post_json(ada, TRANSACTIONS, entry)
    return book


async def get_stats(client: AsyncClient, path: str, **params: Any) -> dict[str, Any]:
    response = await client.get(f"{STATS}/{path}", params=params)
    assert response.status_code == HTTPStatus.OK, response.text
    result: dict[str, Any] = response.json()
    return result
