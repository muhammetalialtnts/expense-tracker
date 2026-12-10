"""Create, read, update, delete, transfers and balances. Listing is in test_transaction_list.py."""

import uuid
from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Transaction
from tests.integration.conftest import Book, post_json
from tests.integration.transactions.conftest import TRANSACTIONS
from tests.support.users import PASSWORD


def _expense(book: Book, **fields: Any) -> dict[str, Any]:
    return {
        "type": "expense",
        "account_id": book.bank,
        "category_id": book.food,
        "amount_minor": 1250,
        "occurred_on": "2026-01-10",
        **fields,
    }


def _transfer(book: Book, **fields: Any) -> dict[str, Any]:
    return {
        "type": "transfer",
        "account_id": book.bank,
        "to_account_id": book.wallet,
        "amount_minor": 20_000,
        "occurred_on": "2026-01-11",
        **fields,
    }


async def _balance(client: AsyncClient, account_id: str) -> int:
    response = await client.get(f"/api/v1/accounts/{account_id}")
    balance: int = response.json()["current_balance_minor"]
    return balance


async def _rows(db_session: AsyncSession) -> list[Transaction]:
    db_session.expire_all()
    return list((await db_session.scalars(select(Transaction))).all())


# --- create --------------------------------------------------------------------------------------


async def test_create_expense(ada: AsyncClient, book: Book) -> None:
    response = await ada.post(TRANSACTIONS, json=_expense(book, payee="  Corner Café ", note="   "))

    assert response.status_code == HTTPStatus.CREATED
    body = response.json()
    assert body["type"] == "expense"
    assert body["account_id"] == book.bank
    assert body["to_account_id"] is None
    assert body["category_id"] == book.food
    assert body["amount_minor"] == 1250
    assert body["currency"] == "USD"  # taken from the account
    assert body["occurred_on"] == "2026-01-10"
    assert body["payee"] == "Corner Café"
    assert body["note"] is None


async def test_create_income_uses_the_account_currency(ada: AsyncClient, book: Book) -> None:
    body = await post_json(
        ada,
        TRANSACTIONS,
        _expense(book, type="income", account_id=book.euro, category_id=book.salary),
    )

    assert body["type"] == "income"
    assert body["currency"] == "EUR"


@pytest.mark.parametrize(
    "fields",
    [
        {"amount_minor": 0},
        {"amount_minor": -5},
        {"amount_minor": 12.5},
        {"amount_minor": "1250"},
        {"amount_minor": 2**53},
        {"occurred_on": "2026-02-30"},
        {"occurred_on": None},
        {"category_id": None},
        {"to_account_id": str(uuid.UUID(int=1))},
        {"type": "refund"},
        {"currency": "USD"},
        {"payee": "x" * 101},
    ],
    ids=lambda fields: f"{next(iter(fields))}={next(iter(fields.values()))!s:.12}",
)
async def test_create_validation_errors(
    ada: AsyncClient, book: Book, fields: dict[str, Any]
) -> None:
    response = await ada.post(TRANSACTIONS, json=_expense(book, **fields))

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


async def test_transfer_shape_is_validated(ada: AsyncClient, book: Book) -> None:
    without_destination = {k: v for k, v in _transfer(book).items() if k != "to_account_id"}
    with_category = _transfer(book, category_id=book.food)

    for body in (without_destination, with_category):
        response = await ada.post(TRANSACTIONS, json=body)
        assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_unusable_accounts_and_categories_are_rejected(
    ada: AsyncClient, bob: AsyncClient, book: Book
) -> None:
    bobs_account = await post_json(
        bob, "/api/v1/accounts", {"name": "Bob", "type": "cash", "currency": "USD"}
    )
    bobs_categories = (await bob.get("/api/v1/categories", params={"kind": "expense"})).json()
    cases = {
        "another user's account": _expense(book, account_id=bobs_account["id"]),
        "unknown account": _expense(book, account_id=str(uuid.uuid4())),
        "another user's category": _expense(book, category_id=bobs_categories["data"][0]["id"]),
        "income category on an expense": _expense(book, category_id=book.salary),
        "transfer to the same account": _transfer(book, to_account_id=book.bank),
        "transfer across currencies": _transfer(book, to_account_id=book.euro),
        "transfer to another user's account": _transfer(book, to_account_id=bobs_account["id"]),
    }

    for case, body in cases.items():
        response = await ada.post(TRANSACTIONS, json=body)
        assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY, case
        assert response.json()["error"]["code"] == "INVALID_TRANSACTION", case


# --- transfers -----------------------------------------------------------------------------------


async def test_transfer_is_stored_as_a_linked_pair(
    ada: AsyncClient, book: Book, db_session: AsyncSession
) -> None:
    body = await post_json(ada, TRANSACTIONS, _transfer(book, payee="Top up"))

    assert body["type"] == "transfer"
    assert body["account_id"] == book.bank
    assert body["to_account_id"] == book.wallet
    assert body["category_id"] is None
    rows = await _rows(db_session)
    assert {(row.type.value, str(row.account_id)) for row in rows} == {
        ("transfer_out", book.bank),
        ("transfer_in", book.wallet),
    }
    assert rows[0].transfer_group_id is not None
    assert rows[0].transfer_group_id == rows[1].transfer_group_id
    assert {row.amount_minor for row in rows} == {20_000}
    assert {row.payee for row in rows} == {"Top up"}


async def test_failed_transfer_writes_nothing(
    ada: AsyncClient, book: Book, db_session: AsyncSession
) -> None:
    response = await ada.post(TRANSACTIONS, json=_transfer(book, to_account_id=str(uuid.uuid4())))

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert await _rows(db_session) == []


async def test_updating_a_transfer_changes_both_sides(
    ada: AsyncClient, book: Book, db_session: AsyncSession
) -> None:
    transfer = await post_json(ada, TRANSACTIONS, _transfer(book))
    savings = await post_json(
        ada, "/api/v1/accounts", {"name": "Savings", "type": "savings", "currency": "USD"}
    )

    response = await ada.patch(
        f"{TRANSACTIONS}/{transfer['id']}",
        json={"amount_minor": 5000, "occurred_on": "2026-01-20", "to_account_id": savings["id"]},
    )

    assert response.status_code == HTTPStatus.OK
    assert response.json()["to_account_id"] == savings["id"]
    rows = await _rows(db_session)
    assert {row.amount_minor for row in rows} == {5000}
    assert {row.occurred_on.isoformat() for row in rows} == {"2026-01-20"}
    assert {str(row.account_id) for row in rows} == {book.bank, savings["id"]}
    assert await _balance(ada, book.wallet) == 0
    assert await _balance(ada, savings["id"]) == 5000


async def test_invalid_transfer_update_changes_nothing(
    ada: AsyncClient, book: Book, db_session: AsyncSession
) -> None:
    transfer = await post_json(ada, TRANSACTIONS, _transfer(book))
    url = f"{TRANSACTIONS}/{transfer['id']}"

    same_account = await ada.patch(url, json={"to_account_id": book.bank, "amount_minor": 1})
    other_currency = await ada.patch(url, json={"account_id": book.euro})
    with_category = await ada.patch(url, json={"category_id": book.food})

    assert same_account.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert other_currency.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert with_category.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert {row.amount_minor for row in await _rows(db_session)} == {20_000}


async def test_deleting_a_transfer_removes_both_sides(
    ada: AsyncClient, book: Book, db_session: AsyncSession
) -> None:
    transfer = await post_json(ada, TRANSACTIONS, _transfer(book))

    response = await ada.delete(f"{TRANSACTIONS}/{transfer['id']}")

    assert response.status_code == HTTPStatus.NO_CONTENT
    assert await _rows(db_session) == []
    assert await _balance(ada, book.wallet) == 0


async def test_incoming_half_of_a_transfer_is_not_addressable(
    ada: AsyncClient, book: Book, db_session: AsyncSession
) -> None:
    await post_json(ada, TRANSACTIONS, _transfer(book))
    incoming = next(row for row in await _rows(db_session) if row.type.value == "transfer_in")

    response = await ada.get(f"{TRANSACTIONS}/{incoming.id}")

    assert response.status_code == HTTPStatus.NOT_FOUND


# --- balances ------------------------------------------------------------------------------------


async def test_account_balances_include_transactions(ada: AsyncClient, book: Book) -> None:
    await post_json(ada, TRANSACTIONS, _expense(book, amount_minor=3000))
    await post_json(
        ada,
        TRANSACTIONS,
        _expense(book, type="income", category_id=book.salary, amount_minor=50_000),
    )
    await post_json(ada, TRANSACTIONS, _transfer(book, amount_minor=20_000))

    # Bank: 100_000 opening - 3_000 + 50_000 - 20_000. Wallet: + 20_000.
    assert await _balance(ada, book.bank) == 127_000
    assert await _balance(ada, book.wallet) == 20_000
    listed = (await ada.get("/api/v1/accounts")).json()["data"]
    assert {a["name"]: a["current_balance_minor"] for a in listed} == {
        "Bank": 127_000,
        "Euro": 0,
        "Wallet": 20_000,
    }


# --- read / update / delete ----------------------------------------------------------------------


async def test_get_transaction(ada: AsyncClient, book: Book) -> None:
    created = await post_json(ada, TRANSACTIONS, _expense(book))

    response = await ada.get(f"{TRANSACTIONS}/{created['id']}")

    assert response.status_code == HTTPStatus.OK
    assert response.json() == created


async def test_update_expense_fields(ada: AsyncClient, book: Book) -> None:
    created = await post_json(ada, TRANSACTIONS, _expense(book, payee="Shop", note="weekly"))

    response = await ada.patch(
        f"{TRANSACTIONS}/{created['id']}",
        json={
            "amount_minor": 999,
            "category_id": book.rent,
            "payee": None,
            "account_id": book.euro,
        },
    )

    assert response.status_code == HTTPStatus.OK
    body = response.json()
    assert body["amount_minor"] == 999
    assert body["category_id"] == book.rent
    assert body["payee"] is None
    assert body["note"] == "weekly"
    assert body["account_id"] == book.euro
    assert body["currency"] == "EUR"
    assert body["updated_at"] >= created["updated_at"]


@pytest.mark.parametrize(
    ("fields", "code"),
    [
        ({"amount_minor": None}, "VALIDATION_ERROR"),
        ({"type": "income"}, "VALIDATION_ERROR"),
        ({"occurred_on": "not a date"}, "VALIDATION_ERROR"),
        ({"to_account_id": str(uuid.UUID(int=1))}, "INVALID_TRANSACTION"),
        ({"category_id": "salary"}, "INVALID_TRANSACTION"),
    ],
)
async def test_update_errors(
    ada: AsyncClient, book: Book, fields: dict[str, Any], code: str
) -> None:
    created = await post_json(ada, TRANSACTIONS, _expense(book))
    if fields.get("category_id") == "salary":
        fields = {"category_id": book.salary}

    response = await ada.patch(f"{TRANSACTIONS}/{created['id']}", json=fields)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == code


async def test_delete_transaction(ada: AsyncClient, book: Book) -> None:
    created = await post_json(ada, TRANSACTIONS, _expense(book))
    url = f"{TRANSACTIONS}/{created['id']}"

    assert (await ada.delete(url)).status_code == HTTPStatus.NO_CONTENT
    assert (await ada.get(url)).status_code == HTTPStatus.NOT_FOUND


# --- accounts and categories with transactions ---------------------------------------------------


async def test_account_with_transactions_cannot_be_deleted(ada: AsyncClient, book: Book) -> None:
    await post_json(ada, TRANSACTIONS, _transfer(book))

    for account_id in (book.bank, book.wallet):  # both sides of the transfer count
        response = await ada.delete(f"/api/v1/accounts/{account_id}")
        assert response.status_code == HTTPStatus.CONFLICT
        assert response.json()["error"]["code"] == "ACCOUNT_HAS_TRANSACTIONS"
    assert (await ada.delete(f"/api/v1/accounts/{book.euro}")).status_code == 204


async def test_category_with_transactions_needs_a_replacement(ada: AsyncClient, book: Book) -> None:
    created = await post_json(ada, TRANSACTIONS, _expense(book))
    url = f"/api/v1/categories/{book.food}"

    without = await ada.delete(url)
    wrong_kind = await ada.delete(url, params={"replacement_id": book.salary})
    itself = await ada.delete(url, params={"replacement_id": book.food})
    moved = await ada.delete(url, params={"replacement_id": book.rent})

    assert without.status_code == HTTPStatus.CONFLICT
    assert without.json()["error"]["code"] == "CATEGORY_HAS_TRANSACTIONS"
    assert wrong_kind.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert wrong_kind.json()["error"]["code"] == "INVALID_REPLACEMENT_CATEGORY"
    assert itself.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert moved.status_code == HTTPStatus.NO_CONTENT
    transaction = (await ada.get(f"{TRANSACTIONS}/{created['id']}")).json()
    assert transaction["category_id"] == book.rent


async def test_deleting_the_user_deletes_all_their_transactions(
    ada: AsyncClient, book: Book, db_session: AsyncSession
) -> None:
    await post_json(ada, TRANSACTIONS, _expense(book))
    await post_json(ada, TRANSACTIONS, _transfer(book))

    response = await ada.request("DELETE", "/api/v1/me", json={"password": PASSWORD})

    assert response.status_code == HTTPStatus.NO_CONTENT
    count = await db_session.execute(select(func.count()).select_from(Transaction))
    assert count.scalar_one() == 0


# --- isolation & auth ----------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("method", "body"),
    [("GET", None), ("PATCH", {"amount_minor": 1}), ("DELETE", None)],
)
async def test_another_users_transaction_is_404(
    ada: AsyncClient,
    bob: AsyncClient,
    book: Book,
    method: str,
    body: dict[str, int] | None,
) -> None:
    created = await post_json(ada, TRANSACTIONS, _expense(book))

    response = await bob.request(method, f"{TRANSACTIONS}/{created['id']}", json=body)

    assert response.status_code == HTTPStatus.NOT_FOUND
    assert response.json()["error"]["code"] == "TRANSACTION_NOT_FOUND"
    assert (await ada.get(f"{TRANSACTIONS}/{created['id']}")).json() == created


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", TRANSACTIONS),
        ("POST", TRANSACTIONS),
        ("GET", f"{TRANSACTIONS}/{uuid.UUID(int=1)}"),
        ("PATCH", f"{TRANSACTIONS}/{uuid.UUID(int=1)}"),
        ("DELETE", f"{TRANSACTIONS}/{uuid.UUID(int=1)}"),
    ],
)
async def test_requires_sign_in(client: AsyncClient, method: str, path: str) -> None:
    response = await client.request(method, path, json={} if method in {"POST", "PATCH"} else None)

    assert response.status_code == HTTPStatus.UNAUTHORIZED
