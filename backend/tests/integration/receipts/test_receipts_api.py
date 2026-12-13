"""Upload, list, download and delete receipts."""

from collections.abc import AsyncIterator
from http import HTTPStatus
from pathlib import Path

import pytest
from fastapi import FastAPI
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.domain.receipts import MAX_RECEIPT_BYTES, MAX_RECEIPTS_PER_TRANSACTION
from app.models import Receipt
from tests.integration.conftest import Book, post_json
from tests.integration.receipts.conftest import (
    JPEG,
    PDF,
    PNG,
    TRANSACTIONS,
    WEBP,
    attach,
    make_expense,
    receipts_url,
    stored_files,
    upload,
)


async def _error_code(response_text: dict[str, object]) -> object:
    error = response_text["error"]
    assert isinstance(error, dict)
    return error["code"]


# --- upload --------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("content", "media_type", "extension"),
    [
        (JPEG, "image/jpeg", ".jpg"),
        (PNG, "image/png", ".png"),
        (WEBP, "image/webp", ".webp"),
        (PDF, "application/pdf", ".pdf"),
    ],
)
async def test_upload_keeps_the_detected_type_and_the_bytes(
    ada: AsyncClient,
    book: Book,
    receipts_dir: Path,
    content: bytes,
    media_type: str,
    extension: str,
) -> None:
    transaction_id = await make_expense(ada, book)

    # The client claims nothing useful; the type comes from the content.
    response = await upload(ada, transaction_id, content, name="scan", content_type=None)

    assert response.status_code == HTTPStatus.CREATED, response.text
    body = response.json()
    assert body["content_type"] == media_type
    assert body["file_name"] == "scan" + extension
    assert body["size_bytes"] == len(content)
    assert body["transaction_id"] == transaction_id
    assert stored_files(receipts_dir) == [body["id"].replace("-", "")]
    assert (receipts_dir / body["id"].replace("-", "")).read_bytes() == content


async def test_upload_accepts_exactly_the_size_limit(
    ada: AsyncClient, book: Book, receipts_dir: Path
) -> None:
    transaction_id = await make_expense(ada, book)

    response = await upload(ada, transaction_id, JPEG + b"0" * (MAX_RECEIPT_BYTES - len(JPEG)))

    assert response.status_code == HTTPStatus.CREATED
    assert response.json()["size_bytes"] == MAX_RECEIPT_BYTES


async def test_upload_refuses_a_declared_size_over_the_limit(
    ada: AsyncClient, book: Book, receipts_dir: Path
) -> None:
    transaction_id = await make_expense(ada, book)

    response = await upload(ada, transaction_id, JPEG + b"0" * MAX_RECEIPT_BYTES)

    assert response.status_code == HTTPStatus.REQUEST_ENTITY_TOO_LARGE
    assert response.json()["error"]["code"] == "RECEIPT_TOO_LARGE"
    assert stored_files(receipts_dir) == []


async def test_the_limit_can_be_lowered_for_the_host(
    app: FastAPI, ada: AsyncClient, book: Book, settings: Settings
) -> None:
    app.state.settings = settings.model_copy(update={"receipt_max_mb": 4})
    transaction_id = await make_expense(ada, book)

    response = await upload(ada, transaction_id, JPEG + b"0" * (4 * 1024 * 1024))

    assert response.status_code == HTTPStatus.REQUEST_ENTITY_TOO_LARGE
    assert "4 MB" in response.json()["error"]["message"]


async def test_upload_stops_reading_a_body_that_has_no_declared_size(
    ada: AsyncClient, book: Book, receipts_dir: Path
) -> None:
    transaction_id = await make_expense(ada, book)
    chunk = b"0" * 1_000_000
    sent = 0

    async def body() -> AsyncIterator[bytes]:
        nonlocal sent
        yield JPEG
        for _ in range(1_000):  # a gigabyte, if anyone kept reading
            sent += 1
            yield chunk

    response = await upload(ada, transaction_id, body())

    assert response.status_code == HTTPStatus.REQUEST_ENTITY_TOO_LARGE
    assert sent <= MAX_RECEIPT_BYTES // len(chunk) + 1
    assert stored_files(receipts_dir) == []


@pytest.mark.parametrize(
    ("content", "content_type"),
    [
        (b"GIF89a" + b"0" * 20, "image/gif"),
        (b"just some text", "image/jpeg"),  # named and labelled as a picture, but is not one
        (b"MZ\x90\x00" + b"0" * 20, "application/octet-stream"),
        (b"<script>alert(1)</script>", "image/png"),
        (b"RIFF\x24\x00\x00\x00WAVEfmt " + b"0" * 20, "image/webp"),
    ],
)
async def test_upload_refuses_content_that_is_not_a_supported_type(
    ada: AsyncClient, book: Book, receipts_dir: Path, content: bytes, content_type: str
) -> None:
    transaction_id = await make_expense(ada, book)

    response = await upload(
        ada, transaction_id, content, name="photo.jpg", content_type=content_type
    )

    assert response.status_code == HTTPStatus.UNSUPPORTED_MEDIA_TYPE
    assert response.json()["error"]["code"] == "RECEIPT_TYPE_NOT_SUPPORTED"
    assert stored_files(receipts_dir) == []


async def test_upload_refuses_a_file_that_is_not_the_type_it_says(
    ada: AsyncClient, book: Book, receipts_dir: Path
) -> None:
    transaction_id = await make_expense(ada, book)

    response = await upload(ada, transaction_id, PDF, name="photo.jpg", content_type="image/jpeg")

    assert response.status_code == HTTPStatus.UNSUPPORTED_MEDIA_TYPE
    assert stored_files(receipts_dir) == []


async def test_upload_refuses_an_empty_file(ada: AsyncClient, book: Book) -> None:
    transaction_id = await make_expense(ada, book)

    response = await upload(ada, transaction_id, b"")

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "RECEIPT_EMPTY"


async def test_upload_cleans_the_name_and_never_uses_it_on_disk(
    ada: AsyncClient, book: Book, receipts_dir: Path
) -> None:
    transaction_id = await make_expense(ada, book)

    response = await upload(ada, transaction_id, name='../../..\\evil\u202e"name.jpg')

    assert response.status_code == HTTPStatus.CREATED
    assert response.json()["file_name"] == "evilname.jpg"
    assert stored_files(receipts_dir) == [response.json()["id"].replace("-", "")]
    assert [p.name for p in receipts_dir.parent.iterdir()] == ["receipts"]


async def test_upload_without_a_name_gets_a_default_one(ada: AsyncClient, book: Book) -> None:
    transaction_id = await make_expense(ada, book)

    response = await ada.post(receipts_url(transaction_id), content=PNG)

    assert response.status_code == HTTPStatus.CREATED
    assert response.json()["file_name"] == "receipt.png"


async def test_upload_refuses_a_very_long_name_parameter(ada: AsyncClient, book: Book) -> None:
    transaction_id = await make_expense(ada, book)

    response = await upload(ada, transaction_id, name="a" * 300)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


async def test_a_transaction_has_at_most_five_receipts(
    ada: AsyncClient, book: Book, receipts_dir: Path
) -> None:
    transaction_id = await make_expense(ada, book)
    for _ in range(MAX_RECEIPTS_PER_TRANSACTION):
        await attach(ada, transaction_id)

    response = await upload(ada, transaction_id)

    assert response.status_code == HTTPStatus.CONFLICT
    assert response.json()["error"]["code"] == "TOO_MANY_RECEIPTS"
    assert len(stored_files(receipts_dir)) == MAX_RECEIPTS_PER_TRANSACTION
    other = await make_expense(ada, book)
    await attach(ada, other)  # the limit is per transaction


async def test_a_transfer_can_have_receipts(
    ada: AsyncClient, book: Book, receipts_dir: Path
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

    await attach(ada, transfer["id"], PDF)

    assert len(stored_files(receipts_dir)) == 1
    assert (await ada.get(f"{TRANSACTIONS}/{transfer['id']}")).json()["receipt_count"] == 1


# --- list and counts -----------------------------------------------------------------------------


async def test_list_shows_only_this_transactions_receipts(ada: AsyncClient, book: Book) -> None:
    transaction_id = await make_expense(ada, book)
    first = await attach(ada, transaction_id, JPEG)
    second = await attach(ada, transaction_id, PDF)
    await attach(ada, await make_expense(ada, book), PNG)  # another transaction's receipt

    response = await ada.get(receipts_url(transaction_id))

    assert response.status_code == HTTPStatus.OK
    # Receipts added in the same database transaction (as in tests) share one timestamp.
    listed = {item["id"]: item for item in response.json()}
    assert set(listed) == {first, second}
    assert listed[second]["content_type"] == "application/pdf"


async def test_list_of_a_transaction_without_receipts_is_empty(
    ada: AsyncClient, book: Book
) -> None:
    transaction_id = await make_expense(ada, book)

    response = await ada.get(receipts_url(transaction_id))

    assert response.json() == []


async def test_transactions_carry_their_receipt_count(ada: AsyncClient, book: Book) -> None:
    with_two = await make_expense(ada, book, payee="Two")
    with_none = await make_expense(ada, book, payee="None")
    await attach(ada, with_two)
    await attach(ada, with_two)

    listed = (await ada.get(TRANSACTIONS)).json()["data"]
    one = (await ada.get(f"{TRANSACTIONS}/{with_two}")).json()

    assert {item["id"]: item["receipt_count"] for item in listed} == {with_two: 2, with_none: 0}
    assert one["receipt_count"] == 2


# --- download ------------------------------------------------------------------------------------


async def test_download_sends_the_file_with_safe_headers(ada: AsyncClient, book: Book) -> None:
    transaction_id = await make_expense(ada, book)
    created = await upload(ada, transaction_id, PDF, name="Market fişi.pdf", content_type=None)
    receipt_id = created.json()["id"]

    response = await ada.get(receipts_url(transaction_id, receipt_id))

    assert response.status_code == HTTPStatus.OK
    assert response.content == PDF
    assert response.headers["content-type"] == "application/pdf"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["cache-control"] == "private, no-store"
    assert response.headers["content-security-policy"] == "default-src 'none'; sandbox"
    disposition = response.headers["content-disposition"]
    assert disposition.startswith("attachment;")
    assert 'filename="Market fi_i.pdf"' in disposition
    assert "filename*=UTF-8''Market%20fi%C5%9Fi.pdf" in disposition


async def test_download_never_lets_a_name_break_out_of_the_header(
    ada: AsyncClient, book: Book
) -> None:
    transaction_id = await make_expense(ada, book)
    created = await upload(ada, transaction_id, name='a";b\r\nX-Evil: 1.jpg')

    response = await ada.get(receipts_url(transaction_id, created.json()["id"]))

    assert "x-evil" not in response.headers
    assert response.headers["content-disposition"].count('"') == 2


async def test_download_sends_the_stored_type_not_the_clients(ada: AsyncClient, book: Book) -> None:
    transaction_id = await make_expense(ada, book)
    created = await upload(ada, transaction_id, PNG, name="x.html", content_type="image/png")

    response = await ada.get(receipts_url(transaction_id, created.json()["id"]))

    assert response.headers["content-type"] == "image/png"


async def test_download_of_a_lost_file_says_so(
    ada: AsyncClient, book: Book, receipts_dir: Path
) -> None:
    transaction_id = await make_expense(ada, book)
    receipt_id = await attach(ada, transaction_id)
    (receipts_dir / receipt_id.replace("-", "")).unlink()

    response = await ada.get(receipts_url(transaction_id, receipt_id))

    assert response.status_code == HTTPStatus.NOT_FOUND
    assert response.json()["error"]["code"] == "RECEIPT_FILE_MISSING"


# --- delete --------------------------------------------------------------------------------------


async def test_delete_removes_the_row_and_the_file(
    ada: AsyncClient, book: Book, receipts_dir: Path, db_session: AsyncSession
) -> None:
    transaction_id = await make_expense(ada, book)
    kept = await attach(ada, transaction_id)
    removed = await attach(ada, transaction_id)

    response = await ada.delete(receipts_url(transaction_id, removed))

    assert response.status_code == HTTPStatus.NO_CONTENT
    assert stored_files(receipts_dir) == [kept.replace("-", "")]
    assert (await db_session.scalar(select(func.count()).select_from(Receipt))) == 1
    again = await ada.delete(receipts_url(transaction_id, removed))
    assert again.status_code == HTTPStatus.NOT_FOUND
    assert (await ada.get(f"{TRANSACTIONS}/{transaction_id}")).json()["receipt_count"] == 1


# --- other users, wrong ids, no session ----------------------------------------------------------


async def test_another_user_sees_nothing(
    ada: AsyncClient, bob: AsyncClient, book: Book, receipts_dir: Path
) -> None:
    transaction_id = await make_expense(ada, book)
    receipt_id = await attach(ada, transaction_id)
    url = receipts_url(transaction_id, receipt_id)

    responses = [
        await bob.get(receipts_url(transaction_id)),
        await upload(bob, transaction_id),
        await bob.get(url),
        await bob.delete(url),
    ]

    assert [r.status_code for r in responses] == [HTTPStatus.NOT_FOUND] * 4
    assert (await ada.get(url)).status_code == HTTPStatus.OK  # still there for the owner
    assert len(stored_files(receipts_dir)) == 1


async def test_a_receipt_is_only_found_under_its_own_transaction(
    ada: AsyncClient, book: Book
) -> None:
    transaction_id = await make_expense(ada, book)
    other_id = await make_expense(ada, book)
    receipt_id = await attach(ada, transaction_id)

    response = await ada.get(receipts_url(other_id, receipt_id))

    assert response.status_code == HTTPStatus.NOT_FOUND
    assert response.json()["error"]["code"] == "RECEIPT_NOT_FOUND"


async def test_unknown_transaction_is_404(ada: AsyncClient) -> None:
    unknown = "00000000-0000-4000-8000-000000000000"

    assert (await ada.get(receipts_url(unknown))).status_code == HTTPStatus.NOT_FOUND
    assert (await upload(ada, unknown)).status_code == HTTPStatus.NOT_FOUND


async def test_every_endpoint_needs_a_session(client: AsyncClient, receipts_dir: Path) -> None:
    unknown = "00000000-0000-4000-8000-000000000000"
    url = receipts_url(unknown, unknown)

    responses = [
        await client.get(receipts_url(unknown)),
        await upload(client, unknown),
        await client.get(url),
        await client.delete(url),
    ]

    assert [r.status_code for r in responses] == [HTTPStatus.UNAUTHORIZED] * 4
    assert stored_files(receipts_dir) == []
