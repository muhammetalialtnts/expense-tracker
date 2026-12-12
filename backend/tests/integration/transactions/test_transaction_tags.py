"""Tags on transactions: create, update, read, filter, export and isolation."""

import csv
import io
import uuid
from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncConnection

from app.models.tag import MAX_TAGS_PER_TRANSACTION
from tests.integration.conftest import Book, post_json
from tests.integration.transactions.conftest import TRANSACTIONS

TAGS = "/api/v1/tags"
EXPORT = f"{TRANSACTIONS}/export.csv"
TAGS_COLUMN = 9


async def _tag(client: AsyncClient, name: str) -> str:
    return str((await post_json(client, TAGS, {"name": name}))["id"])


def _expense(book: Book, **fields: Any) -> dict[str, Any]:
    return {
        "type": "expense",
        "account_id": book.wallet,
        "category_id": book.food,
        "amount_minor": 1250,
        "occurred_on": "2026-01-05",
        **fields,
    }


def _tag_names(transaction: dict[str, Any]) -> list[str]:
    return [tag["name"] for tag in transaction["tags"]]


async def test_a_transaction_without_tag_ids_has_no_tags(ada: AsyncClient, book: Book) -> None:
    created = await post_json(ada, TRANSACTIONS, _expense(book))

    assert created["tags"] == []


async def test_create_with_tags_returns_them_sorted_by_name(ada: AsyncClient, book: Book) -> None:
    work, holiday, alpha = await _tag(ada, "work"), await _tag(ada, "Holiday"), await _tag(ada, "a")

    created = await post_json(ada, TRANSACTIONS, _expense(book, tag_ids=[work, holiday, alpha]))

    assert _tag_names(created) == ["a", "Holiday", "work"]
    assert _tag_names((await ada.get(f"{TRANSACTIONS}/{created['id']}")).json()) == [
        "a",
        "Holiday",
        "work",
    ]


async def test_repeated_ids_count_once(ada: AsyncClient, book: Book) -> None:
    work = await _tag(ada, "work")

    created = await post_json(ada, TRANSACTIONS, _expense(book, tag_ids=[work, work]))

    assert _tag_names(created) == ["work"]


async def test_a_transfer_can_have_tags(ada: AsyncClient, book: Book) -> None:
    work = await _tag(ada, "work")

    created = await post_json(
        ada,
        TRANSACTIONS,
        {
            "type": "transfer",
            "account_id": book.bank,
            "to_account_id": book.wallet,
            "amount_minor": 500,
            "occurred_on": "2026-01-06",
            "tag_ids": [work],
        },
    )

    assert _tag_names(created) == ["work"]
    listed = (await ada.get(TRANSACTIONS, params={"tag_id": work})).json()
    assert [t["id"] for t in listed["data"]] == [created["id"]]
    assert (
        await ada.delete(f"{TRANSACTIONS}/{created['id']}")
    ).status_code == HTTPStatus.NO_CONTENT


async def test_at_most_ten_tags_per_transaction(ada: AsyncClient, book: Book) -> None:
    ids = [await _tag(ada, f"tag {i}") for i in range(MAX_TAGS_PER_TRANSACTION + 1)]

    too_many = await ada.post(TRANSACTIONS, json=_expense(book, tag_ids=ids))
    exactly_ten = await ada.post(TRANSACTIONS, json=_expense(book, tag_ids=ids[:-1]))

    assert too_many.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert exactly_ten.status_code == HTTPStatus.CREATED
    update = await ada.patch(f"{TRANSACTIONS}/{exactly_ten.json()['id']}", json={"tag_ids": ids})
    assert update.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_unknown_and_foreign_tags_are_rejected_alike(
    ada: AsyncClient, bob: AsyncClient, book: Book
) -> None:
    bobs_tag = await _tag(bob, "private")
    mine = await _tag(ada, "mine")

    foreign = await ada.post(TRANSACTIONS, json=_expense(book, tag_ids=[mine, bobs_tag]))
    unknown = await ada.post(TRANSACTIONS, json=_expense(book, tag_ids=[mine, str(uuid.uuid4())]))

    assert foreign.status_code == unknown.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert foreign.json() == unknown.json()
    assert (await ada.get(TRANSACTIONS)).json()["meta"]["total"] == 0


async def test_malformed_tag_ids_are_validation_errors(ada: AsyncClient, book: Book) -> None:
    for bad in (["nope"], "x", [None]):
        response = await ada.post(TRANSACTIONS, json=_expense(book, tag_ids=bad))
        assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_update_replaces_tags_and_omitting_leaves_them(ada: AsyncClient, book: Book) -> None:
    work, trip = await _tag(ada, "work"), await _tag(ada, "trip")
    created = await post_json(ada, TRANSACTIONS, _expense(book, tag_ids=[work]))
    url = f"{TRANSACTIONS}/{created['id']}"

    untouched = await ada.patch(url, json={"note": "hi"})
    replaced = await ada.patch(url, json={"tag_ids": [trip]})
    both = await ada.patch(url, json={"tag_ids": [work, trip], "amount_minor": 99})

    assert _tag_names(untouched.json()) == ["work"]
    assert _tag_names(replaced.json()) == ["trip"]
    assert _tag_names(both.json()) == ["trip", "work"]
    assert both.json()["amount_minor"] == 99


async def test_update_with_an_empty_list_removes_all_tags(ada: AsyncClient, book: Book) -> None:
    work = await _tag(ada, "work")
    created = await post_json(ada, TRANSACTIONS, _expense(book, tag_ids=[work]))

    response = await ada.patch(f"{TRANSACTIONS}/{created['id']}", json={"tag_ids": []})

    assert response.json()["tags"] == []
    assert (await ada.get(f"{TRANSACTIONS}/{created['id']}")).json()["tags"] == []


async def test_update_rejects_null_and_foreign_tags_and_changes_nothing(
    ada: AsyncClient, bob: AsyncClient, book: Book
) -> None:
    work = await _tag(ada, "work")
    created = await post_json(ada, TRANSACTIONS, _expense(book, tag_ids=[work]))
    url = f"{TRANSACTIONS}/{created['id']}"

    null = await ada.patch(url, json={"tag_ids": None})
    foreign = await ada.patch(url, json={"tag_ids": [await _tag(bob, "x")], "amount_minor": 5})

    assert null.status_code == foreign.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    after = (await ada.get(url)).json()
    assert _tag_names(after) == ["work"]
    assert after["amount_minor"] == 1250


async def test_deleting_a_transaction_keeps_the_tag(ada: AsyncClient, book: Book) -> None:
    work = await _tag(ada, "work")
    created = await post_json(ada, TRANSACTIONS, _expense(book, tag_ids=[work]))

    await ada.delete(f"{TRANSACTIONS}/{created['id']}")

    assert [t["name"] for t in (await ada.get(TAGS)).json()["data"]] == ["work"]


async def test_another_users_transaction_tags_stay_private(
    ada: AsyncClient, bob: AsyncClient, book: Book
) -> None:
    work = await _tag(ada, "work")
    created = await post_json(ada, TRANSACTIONS, _expense(book, tag_ids=[work]))

    response = await bob.patch(f"{TRANSACTIONS}/{created['id']}", json={"tag_ids": []})

    assert response.status_code == HTTPStatus.NOT_FOUND
    assert _tag_names((await ada.get(f"{TRANSACTIONS}/{created['id']}")).json()) == ["work"]


# --- filter --------------------------------------------------------------------------------------


async def _seed_filter(ada: AsyncClient, book: Book) -> tuple[str, str, list[str]]:
    work, trip = await _tag(ada, "work"), await _tag(ada, "trip")
    ids = [
        (await post_json(ada, TRANSACTIONS, _expense(book, tag_ids=[work, trip])))["id"],
        (await post_json(ada, TRANSACTIONS, _expense(book, tag_ids=[work])))["id"],
        (await post_json(ada, TRANSACTIONS, _expense(book, tag_ids=[trip])))["id"],
        (await post_json(ada, TRANSACTIONS, _expense(book)))["id"],
    ]
    return work, trip, ids


async def test_filter_by_tag_lists_each_transaction_once(ada: AsyncClient, book: Book) -> None:
    work, _, ids = await _seed_filter(ada, book)

    body = (await ada.get(TRANSACTIONS, params={"tag_id": work})).json()

    assert sorted(t["id"] for t in body["data"]) == sorted(ids[:2])
    assert body["meta"]["total"] == 2


async def test_filter_by_tag_keeps_paging_exact(ada: AsyncClient, book: Book) -> None:
    work, _, ids = await _seed_filter(ada, book)

    seen: list[str] = []
    for page in (1, 2):
        body = (
            await ada.get(TRANSACTIONS, params={"tag_id": work, "page": page, "page_size": 1})
        ).json()
        assert body["meta"]["total"] == 2
        seen += [t["id"] for t in body["data"]]

    assert sorted(seen) == sorted(ids[:2])


async def test_filter_combines_with_other_filters(ada: AsyncClient, book: Book) -> None:
    work, _, _ = await _seed_filter(ada, book)
    other_day = await post_json(
        ada, TRANSACTIONS, _expense(book, occurred_on="2026-02-01", tag_ids=[work])
    )

    body = (await ada.get(TRANSACTIONS, params={"tag_id": work, "date_from": "2026-02-01"})).json()

    assert [t["id"] for t in body["data"]] == [other_day["id"]]


async def test_filtering_by_another_users_or_unknown_tag_finds_nothing(
    ada: AsyncClient, bob: AsyncClient, book: Book
) -> None:
    await _seed_filter(ada, book)
    bobs_tag = await _tag(bob, "work")

    for tag_id in (bobs_tag, str(uuid.uuid4())):
        body = (await ada.get(TRANSACTIONS, params={"tag_id": tag_id})).json()
        assert body["data"] == []
        assert body["meta"]["total"] == 0


async def test_filter_rejects_a_malformed_tag_id(ada: AsyncClient) -> None:
    response = await ada.get(TRANSACTIONS, params={"tag_id": "nope"})

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_the_list_shows_tags_with_a_fixed_number_of_queries(
    ada: AsyncClient, book: Book, db_connection: AsyncConnection
) -> None:
    work, trip = await _tag(ada, "work"), await _tag(ada, "trip")
    statements: list[str] = []

    def count(*args: object) -> None:
        statements.append(str(args[2]))

    async def list_cost() -> int:
        statements.clear()
        response = await ada.get(TRANSACTIONS)
        assert response.status_code == HTTPStatus.OK
        return len(statements)

    event.listen(db_connection.sync_engine, "before_cursor_execute", count)
    try:
        await post_json(ada, TRANSACTIONS, _expense(book, tag_ids=[work]))
        few = await list_cost()
        for _ in range(8):
            await post_json(ada, TRANSACTIONS, _expense(book, tag_ids=[work, trip]))
        many = await list_cost()
    finally:
        event.remove(db_connection.sync_engine, "before_cursor_execute", count)

    assert 0 < few == many


# --- export --------------------------------------------------------------------------------------


def _csv_rows(content: bytes) -> list[list[str]]:
    return list(csv.reader(io.StringIO(content.decode("utf-8").removeprefix("\ufeff"))))


async def test_export_has_a_tags_column(ada: AsyncClient, book: Book) -> None:
    work, trip = await _tag(ada, "work"), await _tag(ada, "Trip, long")
    await post_json(ada, TRANSACTIONS, _expense(book, tag_ids=[work, trip]))
    await post_json(ada, TRANSACTIONS, _expense(book, payee="No tags"))

    rows = _csv_rows((await ada.get(EXPORT)).content)

    assert rows[0][TAGS_COLUMN] == "tags"
    assert sorted(row[TAGS_COLUMN] for row in rows[1:]) == ["", "Trip, long; work"]


async def test_export_neutralises_formula_like_tags(ada: AsyncClient, book: Book) -> None:
    await post_json(ada, TRANSACTIONS, _expense(book, tag_ids=[await _tag(ada, "=1+1")]))

    rows = _csv_rows((await ada.get(EXPORT)).content)

    assert rows[1][TAGS_COLUMN] == "'=1+1"


async def test_export_respects_the_tag_filter_without_duplicate_rows(
    ada: AsyncClient, book: Book
) -> None:
    work, _, _ = await _seed_filter(ada, book)

    rows = _csv_rows((await ada.get(EXPORT, params={"tag_id": work})).content)

    assert len(rows) == 3
    assert all("work" in row[TAGS_COLUMN] for row in rows[1:])


@pytest.mark.parametrize("path", [EXPORT, TRANSACTIONS])
async def test_tag_filter_requires_sign_in(client: AsyncClient, path: str) -> None:
    response = await client.get(path, params={"tag_id": str(uuid.uuid4())})

    assert response.status_code == HTTPStatus.UNAUTHORIZED
