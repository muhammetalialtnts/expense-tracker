import uuid
from collections.abc import AsyncIterator
from http import HTTPStatus
from typing import Any

import pytest
from fastapi import FastAPI
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.pagination import MAX_PAGE_SIZE
from app.models import Account
from tests.conftest import make_client

PASSWORD = "correct horse battery"
ACCOUNTS = "/api/v1/accounts"
WALLET = {"name": "Wallet", "type": "cash", "currency": "USD"}


async def _sign_up(client: AsyncClient, email: str) -> None:
    response = await client.post(
        "/api/v1/auth/register", json={"email": email, "password": PASSWORD, "name": "Test"}
    )
    assert response.status_code == HTTPStatus.CREATED


@pytest.fixture
async def ada(client: AsyncClient) -> AsyncClient:
    await _sign_up(client, "ada@example.com")
    return client


@pytest.fixture
async def bob(app: FastAPI) -> AsyncIterator[AsyncClient]:
    async with await make_client(app) as other:
        await _sign_up(other, "bob@example.com")
        yield other


async def _create(client: AsyncClient, **fields: Any) -> dict[str, Any]:
    response = await client.post(ACCOUNTS, json={**WALLET, **fields})
    assert response.status_code == HTTPStatus.CREATED, response.text
    body: dict[str, Any] = response.json()
    return body


async def _count_accounts(db_session: AsyncSession) -> int:
    return (await db_session.execute(select(func.count()).select_from(Account))).scalar_one()


# --- create --------------------------------------------------------------------------------------


async def test_create_account(ada: AsyncClient) -> None:
    response = await ada.post(
        ACCOUNTS,
        json={
            "name": "  Main bank ",
            "type": "bank",
            "currency": "try",
            "opening_balance_minor": 150_000,
        },
    )

    assert response.status_code == HTTPStatus.CREATED
    body = response.json()
    assert body["name"] == "Main bank"
    assert body["type"] == "bank"
    assert body["currency"] == "TRY"
    assert body["opening_balance_minor"] == 150_000
    assert body["current_balance_minor"] == 150_000
    assert body["is_archived"] is False
    assert uuid.UUID(body["id"])


async def test_opening_balance_defaults_to_zero_and_may_be_negative(ada: AsyncClient) -> None:
    assert (await _create(ada))["current_balance_minor"] == 0

    card = await _create(ada, name="Card", type="credit_card", opening_balance_minor=-42_50)

    assert card["opening_balance_minor"] == -4250
    assert card["current_balance_minor"] == -4250


@pytest.mark.parametrize(
    "fields",
    [
        {"type": "crypto"},
        {"currency": "XYZ"},
        {"currency": "US"},
        {"name": "   "},
        {"name": "x" * 101},
        {"opening_balance_minor": 12.5},
        {"opening_balance_minor": "1250"},
        {"opening_balance_minor": 2**53},
        {"is_archived": True},
    ],
    ids=lambda fields: next(iter(fields)) + "=" + str(next(iter(fields.values())))[:10],
)
async def test_create_validation_errors(ada: AsyncClient, fields: dict[str, Any]) -> None:
    response = await ada.post(ACCOUNTS, json={**WALLET, **fields})

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


async def test_duplicate_name_is_409_but_other_users_may_reuse_it(
    ada: AsyncClient, bob: AsyncClient
) -> None:
    await _create(ada)

    duplicate = await ada.post(ACCOUNTS, json=WALLET)

    assert duplicate.status_code == HTTPStatus.CONFLICT
    assert duplicate.json()["error"]["code"] == "ACCOUNT_NAME_TAKEN"
    # The failed insert must not break the rest of the request handling for later calls.
    await _create(ada, name="Savings", type="savings")
    await _create(bob)


# --- read / list ---------------------------------------------------------------------------------


async def test_get_account(ada: AsyncClient) -> None:
    created = await _create(ada)

    response = await ada.get(f"{ACCOUNTS}/{created['id']}")

    assert response.status_code == HTTPStatus.OK
    assert response.json() == created


async def test_list_hides_archived_unless_asked_and_sorts_by_name(ada: AsyncClient) -> None:
    zeta = await _create(ada, name="zeta")
    await _create(ada, name="Alpha")
    old = await _create(ada, name="Beta")
    await ada.patch(f"{ACCOUNTS}/{old['id']}", json={"is_archived": True})

    active = (await ada.get(ACCOUNTS)).json()
    everything = (await ada.get(ACCOUNTS, params={"include_archived": "true"})).json()

    assert [a["name"] for a in active["data"]] == ["Alpha", "zeta"]
    assert active["meta"] == {"page": 1, "page_size": 50, "total": 2}
    assert [a["name"] for a in everything["data"]] == ["Alpha", "zeta", "Beta"]
    assert everything["meta"]["total"] == 3
    assert active["data"][1]["id"] == zeta["id"]


async def test_list_pagination(ada: AsyncClient) -> None:
    for index in range(5):
        await _create(ada, name=f"Account {index}")

    page_2 = (await ada.get(ACCOUNTS, params={"page": 2, "page_size": 2})).json()
    page_3 = (await ada.get(ACCOUNTS, params={"page": 3, "page_size": 2})).json()

    assert [a["name"] for a in page_2["data"]] == ["Account 2", "Account 3"]
    assert [a["name"] for a in page_3["data"]] == ["Account 4"]
    assert page_3["meta"] == {"page": 3, "page_size": 2, "total": 5}


@pytest.mark.parametrize(
    "params", [{"page": 0}, {"page_size": 0}, {"page_size": MAX_PAGE_SIZE + 1}]
)
async def test_list_rejects_bad_pagination(ada: AsyncClient, params: dict[str, int]) -> None:
    response = await ada.get(ACCOUNTS, params=params)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_list_only_shows_own_accounts(ada: AsyncClient, bob: AsyncClient) -> None:
    await _create(ada)
    await _create(bob, name="Bob's")

    body = (await bob.get(ACCOUNTS)).json()

    assert [a["name"] for a in body["data"]] == ["Bob's"]
    assert body["meta"]["total"] == 1


# --- update --------------------------------------------------------------------------------------


async def test_update_changes_only_sent_fields(ada: AsyncClient) -> None:
    created = await _create(ada, opening_balance_minor=1000)

    response = await ada.patch(
        f"{ACCOUNTS}/{created['id']}", json={"name": "Pocket", "opening_balance_minor": 2500}
    )

    assert response.status_code == HTTPStatus.OK
    body = response.json()
    assert body["name"] == "Pocket"
    assert body["type"] == "cash"
    assert body["opening_balance_minor"] == 2500
    assert body["current_balance_minor"] == 2500
    assert body["updated_at"] >= created["updated_at"]


async def test_archive_and_unarchive(ada: AsyncClient) -> None:
    created = await _create(ada)
    url = f"{ACCOUNTS}/{created['id']}"

    assert (await ada.patch(url, json={"is_archived": True})).json()["is_archived"] is True
    assert (await ada.patch(url, json={"is_archived": False})).json()["is_archived"] is False


@pytest.mark.parametrize(
    "fields",
    [{"currency": "EUR"}, {"name": None}, {"type": "crypto"}, {"opening_balance_minor": 1.5}],
)
async def test_update_validation_errors(ada: AsyncClient, fields: dict[str, Any]) -> None:
    created = await _create(ada)

    response = await ada.patch(f"{ACCOUNTS}/{created['id']}", json=fields)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_rename_to_existing_name_is_409(ada: AsyncClient) -> None:
    await _create(ada)
    savings = await _create(ada, name="Savings")

    response = await ada.patch(f"{ACCOUNTS}/{savings['id']}", json={"name": "Wallet"})

    assert response.status_code == HTTPStatus.CONFLICT
    assert (await ada.get(f"{ACCOUNTS}/{savings['id']}")).json()["name"] == "Savings"


# --- delete --------------------------------------------------------------------------------------


async def test_delete_account(ada: AsyncClient) -> None:
    created = await _create(ada)
    url = f"{ACCOUNTS}/{created['id']}"

    assert (await ada.delete(url)).status_code == HTTPStatus.NO_CONTENT
    assert (await ada.get(url)).status_code == HTTPStatus.NOT_FOUND


async def test_deleting_the_user_deletes_their_accounts(
    ada: AsyncClient, db_session: AsyncSession
) -> None:
    await _create(ada)

    response = await ada.request("DELETE", "/api/v1/me", json={"password": PASSWORD})

    assert response.status_code == HTTPStatus.NO_CONTENT
    assert await _count_accounts(db_session) == 0


# --- isolation & auth ----------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("method", "body"),
    [("GET", None), ("PATCH", {"name": "Mine now"}), ("DELETE", None)],
)
async def test_another_users_account_is_404(
    ada: AsyncClient,
    bob: AsyncClient,
    db_session: AsyncSession,
    method: str,
    body: dict[str, str] | None,
) -> None:
    created = await _create(ada)

    response = await bob.request(method, f"{ACCOUNTS}/{created['id']}", json=body)

    assert response.status_code == HTTPStatus.NOT_FOUND
    assert response.json()["error"]["code"] == "ACCOUNT_NOT_FOUND"
    unchanged = await ada.get(f"{ACCOUNTS}/{created['id']}")
    assert unchanged.json() == created


async def test_unknown_and_malformed_ids(ada: AsyncClient) -> None:
    assert (await ada.get(f"{ACCOUNTS}/{uuid.uuid4()}")).status_code == HTTPStatus.NOT_FOUND
    assert (await ada.get(f"{ACCOUNTS}/not-a-uuid")).status_code == (
        HTTPStatus.UNPROCESSABLE_ENTITY
    )


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", ACCOUNTS),
        ("POST", ACCOUNTS),
        ("GET", f"{ACCOUNTS}/{uuid.UUID(int=1)}"),
        ("PATCH", f"{ACCOUNTS}/{uuid.UUID(int=1)}"),
        ("DELETE", f"{ACCOUNTS}/{uuid.UUID(int=1)}"),
    ],
)
async def test_requires_sign_in(client: AsyncClient, method: str, path: str) -> None:
    response = await client.request(method, path, json=WALLET if method == "POST" else None)

    assert response.status_code == HTTPStatus.UNAUTHORIZED
    assert response.json()["error"]["code"] == "NOT_AUTHENTICATED"
