import uuid
from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.tags import tag_name_key
from app.models import Tag, TransactionTag
from tests.integration.conftest import Book, post_json
from tests.integration.transactions.conftest import TRANSACTIONS

TAGS = "/api/v1/tags"


async def _create(client: AsyncClient, name: str) -> dict[str, Any]:
    return await post_json(client, TAGS, {"name": name})


async def _names(client: AsyncClient) -> list[str]:
    response = await client.get(TAGS)
    assert response.status_code == HTTPStatus.OK
    return [tag["name"] for tag in response.json()["data"]]


async def test_create_and_list_tags_sorted_by_name_ignoring_case(ada: AsyncClient) -> None:
    created = await _create(ada, "  work  ")
    await _create(ada, "Holiday")
    await _create(ada, "alpha")

    assert created["name"] == "work"
    assert await _names(ada) == ["alpha", "Holiday", "work"]
    assert (await ada.get(TAGS)).json()["meta"]["total"] == 3


@pytest.mark.parametrize("name", ["", "   ", "x" * 31])
async def test_create_rejects_empty_and_too_long_names(ada: AsyncClient, name: str) -> None:
    response = await ada.post(TAGS, json={"name": name})

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_a_name_of_the_maximum_length_is_fine(ada: AsyncClient) -> None:
    assert (await ada.post(TAGS, json={"name": "x" * 30})).status_code == HTTPStatus.CREATED


@pytest.mark.parametrize(
    ("first", "second"),
    [
        ("Holiday", "holiday"),
        ("Holiday", "  HOLIDAY "),
        ("Iş", "iş"),
        ("İş", "ış"),
        ("IŞ", "İş"),
        ("Straße", "STRASSE"),
    ],
)
async def test_a_name_that_differs_only_in_case_is_a_duplicate(
    ada: AsyncClient, first: str, second: str
) -> None:
    await _create(ada, first)

    response = await ada.post(TAGS, json={"name": second})

    assert response.status_code == HTTPStatus.CONFLICT
    assert response.json()["error"]["code"] == "TAG_NAME_TAKEN"
    assert await _names(ada) == [first]


async def test_different_users_can_use_the_same_name(ada: AsyncClient, bob: AsyncClient) -> None:
    await _create(ada, "Holiday")

    await _create(bob, "Holiday")

    assert await _names(bob) == ["Holiday"]


async def test_the_database_enforces_unique_names_too(
    ada: AsyncClient, db_session: AsyncSession
) -> None:
    created = await _create(ada, "Iş")
    owner_id = (
        await db_session.execute(select(Tag.user_id).where(Tag.id == uuid.UUID(created["id"])))
    ).scalar_one()

    with pytest.raises(IntegrityError):
        async with db_session.begin_nested():
            db_session.add(Tag(user_id=owner_id, name="ıŞ", name_key=tag_name_key("ıŞ")))


async def test_rename_a_tag(ada: AsyncClient) -> None:
    tag = await _create(ada, "Trip")

    response = await ada.patch(f"{TAGS}/{tag['id']}", json={"name": "Journey"})

    assert response.status_code == HTTPStatus.OK
    assert response.json()["name"] == "Journey"
    assert await _names(ada) == ["Journey"]


async def test_rename_can_change_only_the_case(ada: AsyncClient) -> None:
    tag = await _create(ada, "trip")

    response = await ada.patch(f"{TAGS}/{tag['id']}", json={"name": "Trip"})

    assert response.status_code == HTTPStatus.OK
    assert response.json()["name"] == "Trip"


async def test_rename_to_an_existing_name_is_a_conflict(ada: AsyncClient) -> None:
    await _create(ada, "Trip")
    other = await _create(ada, "Work")

    response = await ada.patch(f"{TAGS}/{other['id']}", json={"name": "TRIP"})

    assert response.status_code == HTTPStatus.CONFLICT
    assert await _names(ada) == ["Trip", "Work"]


@pytest.mark.parametrize("body", [{}, {"name": ""}, {"name": None}, {"name": "x" * 31}])
async def test_rename_validates_the_name(ada: AsyncClient, body: dict[str, Any]) -> None:
    tag = await _create(ada, "Trip")

    response = await ada.patch(f"{TAGS}/{tag['id']}", json=body)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_renaming_or_deleting_a_tag_keeps_the_transactions(
    ada: AsyncClient, book: Book, db_session: AsyncSession
) -> None:
    tag = await _create(ada, "Trip")
    created = await post_json(
        ada,
        TRANSACTIONS,
        {
            "type": "expense",
            "account_id": book.wallet,
            "category_id": book.food,
            "amount_minor": 1250,
            "occurred_on": "2026-01-05",
            "tag_ids": [tag["id"]],
        },
    )

    await ada.patch(f"{TAGS}/{tag['id']}", json={"name": "Journey"})
    renamed = (await ada.get(f"{TRANSACTIONS}/{created['id']}")).json()
    response = await ada.delete(f"{TAGS}/{tag['id']}")
    after = (await ada.get(f"{TRANSACTIONS}/{created['id']}")).json()

    assert [t["name"] for t in renamed["tags"]] == ["Journey"]
    assert response.status_code == HTTPStatus.NO_CONTENT
    assert after == {**created, "tags": [], "updated_at": after["updated_at"]}
    assert after["amount_minor"] == 1250
    links = (
        await db_session.execute(select(func.count()).select_from(TransactionTag))
    ).scalar_one()
    assert links == 0


async def test_delete_unknown_tag_is_404(ada: AsyncClient) -> None:
    assert (await ada.delete(f"{TAGS}/{uuid.uuid4()}")).status_code == HTTPStatus.NOT_FOUND


@pytest.mark.parametrize(("method", "body"), [("PATCH", {"name": "Hacked"}), ("DELETE", None)])
async def test_another_users_tag_is_404(
    ada: AsyncClient, bob: AsyncClient, method: str, body: dict[str, str] | None
) -> None:
    tag = await _create(ada, "Trip")

    response = await bob.request(method, f"{TAGS}/{tag['id']}", json=body)

    assert response.status_code == HTTPStatus.NOT_FOUND
    assert response.json()["error"]["code"] == "TAG_NOT_FOUND"
    assert await _names(ada) == ["Trip"]
    assert await _names(bob) == []


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", TAGS),
        ("POST", TAGS),
        ("PATCH", f"{TAGS}/{uuid.UUID(int=1)}"),
        ("DELETE", f"{TAGS}/{uuid.UUID(int=1)}"),
    ],
)
async def test_requires_sign_in(client: AsyncClient, method: str, path: str) -> None:
    response = await client.request(
        method, path, json={"name": "x"} if method in {"POST", "PATCH"} else None
    )

    assert response.status_code == HTTPStatus.UNAUTHORIZED
