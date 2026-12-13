"""Receipts of the signed-in user's transactions.

Order of an upload, so that files and rows never drift apart: the file is written first, then the
row is inserted in the request's transaction. If the request fails or is rolled back, the file is
removed again; if the process dies in between, the daily sweep removes it. A row is therefore
never visible without its file. Deletes work the other way round: the file goes only after the
commit (see `cleanup.py`).
"""

import hashlib
import uuid
from collections.abc import AsyncIterator

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import run_after_rollback
from app.domain.receipts import (
    MAX_RECEIPT_BYTES,
    MAX_RECEIPTS_PER_TRANSACTION,
    SNIFF_BYTES,
    ReceiptType,
    clean_file_name,
    declared_type_matches,
    detect_receipt_type,
)
from app.models import Receipt, User
from app.modules.receipts import repository
from app.modules.receipts.cleanup import remove_files_after_commit
from app.modules.receipts.errors import (
    EmptyReceiptError,
    ReceiptFileMissingError,
    ReceiptNotFoundError,
    ReceiptTooLargeError,
    TooManyReceiptsError,
    UnsupportedReceiptTypeError,
)
from app.modules.receipts.storage import ReceiptStore
from app.modules.transactions import repository as transactions
from app.modules.transactions.errors import TransactionNotFoundError


async def read_limited(chunks: AsyncIterator[bytes], *, limit: int) -> bytes:
    """Collect a request body, stopping as soon as it passes `limit` bytes.

    The size is counted while reading, so a body that lies about (or hides) its length can't make
    the server hold more than `limit` bytes plus one chunk."""
    content = bytearray()
    async for chunk in chunks:
        content.extend(chunk)
        if len(content) > limit:
            raise ReceiptTooLargeError(limit)
    return bytes(content)


def check_receipt_file(content: bytes, declared_content_type: str | None) -> ReceiptType:
    """The detected type of a receipt file, or the error that says why it is refused."""
    if not content:
        raise EmptyReceiptError
    if len(content) > MAX_RECEIPT_BYTES:
        raise ReceiptTooLargeError(MAX_RECEIPT_BYTES)
    detected = detect_receipt_type(content[:SNIFF_BYTES])
    if detected is None:
        raise UnsupportedReceiptTypeError
    if not declared_type_matches(declared_content_type, detected):
        raise UnsupportedReceiptTypeError("The file is not of the type it says it is")
    return detected


async def _own_transaction_id(
    session: AsyncSession, user: User, transaction_id: uuid.UUID
) -> uuid.UUID:
    view = await transactions.get_transaction(session, user.id, transaction_id)
    if view is None:
        raise TransactionNotFoundError
    return view.entry.id


async def list_receipts(
    session: AsyncSession, user: User, transaction_id: uuid.UUID
) -> list[Receipt]:
    await _own_transaction_id(session, user, transaction_id)
    return await repository.list_for_transaction(session, user.id, transaction_id)


async def add_receipt(
    session: AsyncSession,
    user: User,
    store: ReceiptStore,
    transaction_id: uuid.UUID,
    *,
    content: bytes,
    file_name: str,
    declared_content_type: str | None,
) -> Receipt:
    await _own_transaction_id(session, user, transaction_id)
    detected = check_receipt_file(content, declared_content_type)

    # Uploads of one transaction take turns, so two at once can't both pass the limit.
    if transaction_id not in await repository.lock_transactions(session, [transaction_id]):
        raise TransactionNotFoundError  # deleted while the file was being uploaded
    receipt_count = await repository.count_for_transaction(session, transaction_id)
    if receipt_count >= MAX_RECEIPTS_PER_TRANSACTION:
        raise TooManyReceiptsError

    receipt = Receipt(
        id=uuid.uuid4(),
        user_id=user.id,
        transaction_id=transaction_id,
        file_name=clean_file_name(file_name, detected),
        content_type=detected.value,
        size_bytes=len(content),
        content_sha256=hashlib.sha256(content).hexdigest(),
    )
    await store.save(receipt.id, content)

    async def remove_unused_file() -> None:
        await store.remove([receipt.id])

    run_after_rollback(session, remove_unused_file)
    await repository.add_receipt(session, receipt)
    return receipt


async def get_receipt(
    session: AsyncSession, user: User, transaction_id: uuid.UUID, receipt_id: uuid.UUID
) -> Receipt:
    receipt = await repository.get_receipt(session, user.id, transaction_id, receipt_id)
    if receipt is None:
        raise ReceiptNotFoundError
    return receipt


async def open_receipt(
    session: AsyncSession,
    user: User,
    store: ReceiptStore,
    transaction_id: uuid.UUID,
    receipt_id: uuid.UUID,
) -> tuple[Receipt, bytes]:
    """The receipt and the content of its file."""
    receipt = await get_receipt(session, user, transaction_id, receipt_id)
    content = await store.read(receipt.id)
    if content is None:
        raise ReceiptFileMissingError
    return receipt, content


async def delete_receipt(
    session: AsyncSession,
    user: User,
    store: ReceiptStore,
    transaction_id: uuid.UUID,
    receipt_id: uuid.UUID,
) -> None:
    receipt = await get_receipt(session, user, transaction_id, receipt_id)
    await repository.delete_receipt(session, receipt)
    remove_files_after_commit(session, store, [receipt.id])
