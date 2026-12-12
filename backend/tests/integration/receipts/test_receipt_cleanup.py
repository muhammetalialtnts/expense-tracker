"""Files and rows stay in step: every way a transaction, receipt or user can go also removes the
files, and a failure at the wrong moment never leaves a row without a file."""

import uuid
from collections.abc import Collection
from http import HTTPStatus
from pathlib import Path

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Receipt
from app.modules.receipts import service as receipts_service
from app.modules.receipts.storage import ReceiptStore
from tests.integration.conftest import Book, post_json
from tests.integration.receipts.conftest import (
    PDF,
    TRANSACTIONS,
    attach,
    make_expense,
    receipts_url,
    stored_files,
    upload,
)
from tests.integration.recurring.conftest import RECURRING, make_payment
from tests.support.users import PASSWORD


async def _receipt_rows(db_session: AsyncSession) -> int:
    return (await db_session.scalar(select(func.count()).select_from(Receipt))) or 0


# --- every path that deletes transactions or users -----------------------------------------------


async def test_deleting_a_transaction_deletes_its_receipts_and_files(
    ada: AsyncClient, book: Book, receipts_dir: Path, db_session: AsyncSession
) -> None:
    doomed = await make_expense(ada, book)
    kept = await make_expense(ada, book)
    await attach(ada, doomed)
    await attach(ada, doomed, PDF)
    kept_receipt = await attach(ada, kept)

    response = await ada.delete(f"{TRANSACTIONS}/{doomed}")

    assert response.status_code == HTTPStatus.NO_CONTENT
    assert stored_files(receipts_dir) == [kept_receipt.replace("-", "")]
    assert await _receipt_rows(db_session) == 1


async def test_deleting_a_transfer_deletes_the_receipts_of_both_sides(
    ada: AsyncClient, book: Book, receipts_dir: Path, db_session: AsyncSession
) -> None:
    transfer = await post_json(
        ada,
        TRANSACTIONS,
        {
            "type": "transfer",
            "account_id": book.bank,
            "to_account_id": book.wallet,
            "amount_minor": 500,
            "occurred_on": "2026-01-11",
        },
    )
    await attach(ada, transfer["id"])

    response = await ada.delete(f"{TRANSACTIONS}/{transfer['id']}")

    assert response.status_code == HTTPStatus.NO_CONTENT
    assert stored_files(receipts_dir) == []
    assert await _receipt_rows(db_session) == 0


async def test_undoing_a_recurring_payment_deletes_the_receipts_of_its_transaction(
    ada: AsyncClient, book: Book, receipts_dir: Path, db_session: AsyncSession
) -> None:
    payment = await make_payment(ada, book)
    paid = await post_json(ada, f"{RECURRING}/{payment['id']}/pay", {})
    await attach(ada, paid["transaction"]["id"])

    response = await ada.post(
        f"{RECURRING}/{payment['id']}/undo-pay", json={"transaction_id": paid["transaction"]["id"]}
    )

    assert response.status_code == HTTPStatus.OK, response.text
    assert stored_files(receipts_dir) == []
    assert await _receipt_rows(db_session) == 0


async def test_deleting_the_recurring_payment_keeps_the_receipts_of_its_transactions(
    ada: AsyncClient, book: Book, receipts_dir: Path
) -> None:
    payment = await make_payment(ada, book)
    paid = await post_json(ada, f"{RECURRING}/{payment['id']}/pay", {})
    await attach(ada, paid["transaction"]["id"])

    await ada.delete(f"{RECURRING}/{payment['id']}")

    assert len(stored_files(receipts_dir)) == 1


async def test_an_account_with_receipts_cannot_be_deleted(
    ada: AsyncClient, book: Book, receipts_dir: Path
) -> None:
    await attach(ada, await make_expense(ada, book))

    response = await ada.delete(f"/api/v1/accounts/{book.bank}")

    assert response.status_code == HTTPStatus.CONFLICT
    assert len(stored_files(receipts_dir)) == 1


async def test_deleting_the_user_deletes_all_their_files_and_only_theirs(
    ada: AsyncClient,
    bob: AsyncClient,
    book: Book,
    receipts_dir: Path,
    db_session: AsyncSession,
) -> None:
    await attach(ada, await make_expense(ada, book))
    await attach(ada, await make_expense(ada, book), PDF)
    bob_account = await post_json(
        bob, "/api/v1/accounts", {"name": "Cash", "type": "cash", "currency": "USD"}
    )
    bob_category = (await bob.get("/api/v1/categories", params={"kind": "expense"})).json()["data"][
        0
    ]
    bob_expense = await post_json(
        bob,
        TRANSACTIONS,
        {
            "type": "expense",
            "account_id": bob_account["id"],
            "category_id": bob_category["id"],
            "amount_minor": 100,
            "occurred_on": "2026-01-10",
        },
    )
    bobs_receipt = await attach(bob, bob_expense["id"])

    response = await ada.request("DELETE", "/api/v1/me", json={"password": PASSWORD})

    assert response.status_code == HTTPStatus.NO_CONTENT, response.text
    assert stored_files(receipts_dir) == [bobs_receipt.replace("-", "")]
    assert await _receipt_rows(db_session) == 1


async def test_a_wrong_password_deletes_nothing(
    ada: AsyncClient, book: Book, receipts_dir: Path
) -> None:
    await attach(ada, await make_expense(ada, book))

    response = await ada.request("DELETE", "/api/v1/me", json={"password": "not the password"})

    assert response.status_code == HTTPStatus.BAD_REQUEST
    assert len(stored_files(receipts_dir)) == 1


# --- failures at the wrong moment ----------------------------------------------------------------


async def test_a_failed_upload_leaves_neither_a_row_nor_a_file(
    ada: AsyncClient,
    book: Book,
    receipts_dir: Path,
    db_session: AsyncSession,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    transaction_id = await make_expense(ada, book)

    async def fail(*_: object) -> None:
        raise RuntimeError("the database went away")

    monkeypatch.setattr("app.modules.receipts.service.repository.add_receipt", fail)

    response = await upload(ada, transaction_id)

    assert response.status_code == HTTPStatus.INTERNAL_SERVER_ERROR
    assert stored_files(receipts_dir) == []
    assert await _receipt_rows(db_session) == 0


async def test_a_rolled_back_transaction_delete_keeps_the_files(
    ada: AsyncClient,
    book: Book,
    receipts_dir: Path,
    db_session: AsyncSession,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    transaction_id = await make_expense(ada, book)
    receipt_id = await attach(ada, transaction_id)

    async def fail(*_: object) -> None:
        raise RuntimeError("the delete failed after the files were queued for removal")

    monkeypatch.setattr(AsyncSession, "delete", fail)

    response = await ada.delete(f"{TRANSACTIONS}/{transaction_id}")

    assert response.status_code == HTTPStatus.INTERNAL_SERVER_ERROR
    assert stored_files(receipts_dir) == [receipt_id.replace("-", "")]
    assert await _receipt_rows(db_session) == 1
    assert (await ada.get(receipts_url(transaction_id, receipt_id))).status_code == HTTPStatus.OK


async def test_a_rolled_back_receipt_delete_keeps_the_file(
    ada: AsyncClient,
    book: Book,
    receipts_dir: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    transaction_id = await make_expense(ada, book)
    receipt_id = await attach(ada, transaction_id)

    original = receipts_service.remove_files_after_commit

    def queue_then_fail(
        session: AsyncSession, store: ReceiptStore, receipt_ids: Collection[uuid.UUID]
    ) -> None:
        original(session, store, receipt_ids)
        raise RuntimeError("the request failed after the file was queued for removal")

    monkeypatch.setattr(receipts_service, "remove_files_after_commit", queue_then_fail)

    response = await ada.delete(receipts_url(transaction_id, receipt_id))

    assert response.status_code == HTTPStatus.INTERNAL_SERVER_ERROR
    assert stored_files(receipts_dir) == [receipt_id.replace("-", "")]
    assert (await ada.get(receipts_url(transaction_id, receipt_id))).status_code == HTTPStatus.OK


async def test_a_file_that_cannot_be_deleted_does_not_fail_the_request(
    ada: AsyncClient,
    book: Book,
    receipts_dir: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    transaction_id = await make_expense(ada, book)
    await attach(ada, transaction_id)

    def locked(*_: object, **__: object) -> None:
        raise PermissionError("in use")

    monkeypatch.setattr(Path, "unlink", locked)

    response = await ada.delete(f"{TRANSACTIONS}/{transaction_id}")

    assert response.status_code == HTTPStatus.NO_CONTENT  # the sweep removes the file later
    assert len(stored_files(receipts_dir)) == 1
