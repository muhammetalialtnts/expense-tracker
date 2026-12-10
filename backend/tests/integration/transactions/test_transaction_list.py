"""GET /transactions: filters, search, sorting, pagination and isolation."""

import uuid
from datetime import UTC, datetime, timedelta
from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Transaction
from tests.integration.conftest import Book, post_json
from tests.integration.transactions.conftest import TRANSACTIONS


@pytest.fixture
async def seeded(ada: AsyncClient, book: Book) -> dict[str, str]:
    """Five transactions across January 2026; returns their ids by a short label."""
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
    entries = {
        "groceries": {
            "type": "expense",
            "account_id": book.bank,
            "category_id": book.food,
            "amount_minor": 4500,
            "occurred_on": "2026-01-05",
            "payee": "SuperMart",
        },
        "latte": {
            "type": "expense",
            "account_id": book.wallet,
            "category_id": coffee["id"],
            "amount_minor": 450,
            "occurred_on": "2026-01-12",
            "payee": "Bean There",
            "note": "100% arabica",
        },
        "rent": {
            "type": "expense",
            "account_id": book.bank,
            "category_id": book.rent,
            "amount_minor": 120_000,
            "occurred_on": "2026-01-01",
            "payee": "Landlord",
        },
        "salary": {
            "type": "income",
            "account_id": book.bank,
            "category_id": book.salary,
            "amount_minor": 300_000,
            "occurred_on": "2026-01-31",
            "note": "January supermarket job",
        },
        "top_up": {
            "type": "transfer",
            "account_id": book.bank,
            "to_account_id": book.wallet,
            "amount_minor": 10_000,
            "occurred_on": "2026-01-10",
        },
    }
    return {
        label: (await post_json(ada, TRANSACTIONS, body))["id"] for label, body in entries.items()
    }


async def _labels(client: AsyncClient, seeded: dict[str, str], **params: Any) -> list[str]:
    response = await client.get(TRANSACTIONS, params=params)
    assert response.status_code == HTTPStatus.OK, response.text
    by_id = {transaction_id: label for label, transaction_id in seeded.items()}
    return [by_id[t["id"]] for t in response.json()["data"]]


async def test_default_order_is_newest_first_with_transfers_once(
    ada: AsyncClient, seeded: dict[str, str]
) -> None:
    assert await _labels(ada, seeded) == ["salary", "latte", "top_up", "groceries", "rent"]


async def test_filter_by_inclusive_date_range(ada: AsyncClient, seeded: dict[str, str]) -> None:
    labels = await _labels(ada, seeded, date_from="2026-01-05", date_to="2026-01-12")

    assert labels == ["latte", "top_up", "groceries"]


async def test_filter_by_account_matches_both_sides_of_transfers(
    ada: AsyncClient, book: Book, seeded: dict[str, str]
) -> None:
    assert await _labels(ada, seeded, account_id=book.wallet) == ["latte", "top_up"]
    assert await _labels(ada, seeded, account_id=book.euro) == []


async def test_filter_by_category_includes_subcategories(
    ada: AsyncClient, book: Book, seeded: dict[str, str]
) -> None:
    assert await _labels(ada, seeded, category_id=book.food) == ["latte", "groceries"]
    assert await _labels(ada, seeded, category_id=book.rent) == ["rent"]


@pytest.mark.parametrize(
    ("kind", "expected"),
    [
        ("expense", ["latte", "groceries", "rent"]),
        ("income", ["salary"]),
        ("transfer", ["top_up"]),
    ],
)
async def test_filter_by_type(
    ada: AsyncClient, seeded: dict[str, str], kind: str, expected: list[str]
) -> None:
    assert await _labels(ada, seeded, type=kind) == expected


@pytest.mark.parametrize(
    ("query", "expected"),
    [
        ("supermart", ["groceries"]),  # payee, case-insensitive
        ("SUPERMARKET", ["salary"]),  # note
        ("super", ["salary", "groceries"]),  # payee or note
        ("100%", ["latte"]),  # % is literal, not a wildcard
        ("%", ["latte"]),
        ("_", []),
    ],
)
async def test_text_search_in_payee_and_note(
    ada: AsyncClient, seeded: dict[str, str], query: str, expected: list[str]
) -> None:
    assert await _labels(ada, seeded, q=query) == expected


async def test_filters_combine(ada: AsyncClient, book: Book, seeded: dict[str, str]) -> None:
    labels = await _labels(
        ada, seeded, account_id=book.bank, type="expense", date_from="2026-01-02"
    )

    assert labels == ["groceries"]


@pytest.mark.parametrize(
    ("sort", "expected"),
    [
        ("amount", ["latte", "groceries", "top_up", "rent", "salary"]),
        ("-amount", ["salary", "rent", "top_up", "groceries", "latte"]),
        ("occurred_on", ["rent", "groceries", "top_up", "latte", "salary"]),
    ],
)
async def test_sorting(
    ada: AsyncClient, seeded: dict[str, str], sort: str, expected: list[str]
) -> None:
    assert await _labels(ada, seeded, sort=sort) == expected


async def test_sort_by_created_at(
    ada: AsyncClient, seeded: dict[str, str], db_session: AsyncSession
) -> None:
    # Every row in a test shares one database transaction, so now() gives them all the same
    # created_at; spread them out (in seeding order) to make the order observable.
    for minutes, transaction_id in enumerate(seeded.values()):
        await db_session.execute(
            update(Transaction)
            .where(Transaction.id == uuid.UUID(transaction_id))
            .values(created_at=datetime(2026, 1, 1, tzinfo=UTC) + timedelta(minutes=minutes))
        )
    await db_session.flush()

    assert await _labels(ada, seeded, sort="created_at") == list(seeded)
    assert await _labels(ada, seeded, sort="-created_at") == list(reversed(seeded))


async def test_pagination(ada: AsyncClient, seeded: dict[str, str]) -> None:
    response = await ada.get(TRANSACTIONS, params={"page": 2, "page_size": 2})

    body = response.json()
    assert [t["id"] for t in body["data"]] == [seeded["top_up"], seeded["groceries"]]
    assert body["meta"] == {"page": 2, "page_size": 2, "total": 5}


async def test_total_respects_filters(ada: AsyncClient, seeded: dict[str, str]) -> None:
    response = await ada.get(TRANSACTIONS, params={"type": "expense", "page_size": 1})

    assert response.json()["meta"]["total"] == 3


@pytest.mark.parametrize(
    "params",
    [
        {"date_from": "2026-02-01", "date_to": "2026-01-01"},
        {"date_from": "yesterday"},
        {"type": "refund"},
        {"sort": "payee"},
        {"account_id": "nope"},
        {"q": "x" * 101},
    ],
)
async def test_bad_filters_are_422(ada: AsyncClient, params: dict[str, str]) -> None:
    response = await ada.get(TRANSACTIONS, params=params)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_other_users_see_none_of_it(
    bob: AsyncClient, book: Book, seeded: dict[str, str]
) -> None:
    everything = await bob.get(TRANSACTIONS)
    by_adas_account = await bob.get(TRANSACTIONS, params={"account_id": book.bank})

    assert everything.json() == {"data": [], "meta": {"page": 1, "page_size": 50, "total": 0}}
    assert by_adas_account.json()["data"] == []
