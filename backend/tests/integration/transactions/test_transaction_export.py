"""GET /transactions/export.csv: the list's filters, as a CSV download."""

import csv
import io
from http import HTTPStatus

from httpx import AsyncClient, Response

from tests.integration.conftest import Book, post_json
from tests.integration.transactions.conftest import TRANSACTIONS

EXPORT = f"{TRANSACTIONS}/export.csv"
BOM = "\ufeff"


def rows(response: Response) -> list[list[str]]:
    text = response.content.decode("utf-8")
    assert text.startswith(BOM)
    return list(csv.reader(io.StringIO(text.removeprefix(BOM))))


async def seed(ada: AsyncClient, book: Book) -> None:
    await post_json(
        ada,
        TRANSACTIONS,
        {
            "type": "expense",
            "account_id": book.wallet,
            "category_id": book.food,
            "amount_minor": 1250,
            "occurred_on": "2026-01-05",
            "payee": "Bakery",
        },
    )
    await post_json(
        ada,
        TRANSACTIONS,
        {
            "type": "income",
            "account_id": book.bank,
            "category_id": book.salary,
            "amount_minor": 300_000,
            "occurred_on": "2026-01-01",
            "payee": "=cmd",
            "note": "January, net",
        },
    )
    await post_json(
        ada,
        TRANSACTIONS,
        {
            "type": "transfer",
            "account_id": book.bank,
            "to_account_id": book.wallet,
            "amount_minor": 5000,
            "occurred_on": "2026-02-10",
        },
    )


async def test_export_returns_every_transaction_as_csv(ada: AsyncClient, book: Book) -> None:
    await seed(ada, book)

    response = await ada.get(EXPORT)

    assert response.status_code == HTTPStatus.OK
    assert response.headers["content-type"] == "text/csv; charset=utf-8"
    # 15 January 2026 (the frozen clock) is the export date when the range is open.
    assert response.headers["content-disposition"] == (
        'attachment; filename="transactions_2026-01-15.csv"'
    )
    assert rows(response) == [
        [
            "date",
            "type",
            "amount",
            "currency",
            "account",
            "to_account",
            "category",
            "payee",
            "note",
            "tags",
        ],
        ["2026-02-10", "transfer", "50.00", "USD", "Bank", "Wallet", "", "", "", ""],
        ["2026-01-05", "expense", "12.50", "USD", "Wallet", "", "Food", "Bakery", "", ""],
        [
            "2026-01-01",
            "income",
            "3000.00",
            "USD",
            "Bank",
            "",
            "Salary",
            "'=cmd",
            "January, net",
            "",
        ],
    ]


async def test_export_applies_the_list_filters(ada: AsyncClient, book: Book) -> None:
    await seed(ada, book)

    response = await ada.get(
        EXPORT,
        params={"date_from": "2026-01-01", "date_to": "2026-01-31", "type": "expense"},
    )

    assert response.headers["content-disposition"] == (
        'attachment; filename="transactions_2026-01-01_2026-01-31.csv"'
    )
    assert [line[7] for line in rows(response)[1:]] == ["Bakery"]


async def test_export_follows_the_sort(ada: AsyncClient, book: Book) -> None:
    await seed(ada, book)

    response = await ada.get(EXPORT, params={"sort": "amount"})

    assert [line[2] for line in rows(response)[1:]] == ["12.50", "50.00", "3000.00"]


async def test_export_with_nothing_to_export_is_just_the_header(
    ada: AsyncClient, book: Book
) -> None:
    response = await ada.get(EXPORT)

    assert len(rows(response)) == 1


async def test_export_never_includes_another_users_transactions(
    ada: AsyncClient, bob: AsyncClient, book: Book
) -> None:
    await seed(ada, book)

    response = await bob.get(EXPORT)

    assert len(rows(response)) == 1


async def test_export_rejects_invalid_filters(ada: AsyncClient) -> None:
    response = await ada.get(EXPORT, params={"date_from": "2026-02-01", "date_to": "2026-01-01"})

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_export_requires_sign_in(client: AsyncClient) -> None:
    assert (await client.get(EXPORT)).status_code == HTTPStatus.UNAUTHORIZED
