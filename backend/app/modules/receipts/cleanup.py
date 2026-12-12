"""Removing receipt files when what owns them is deleted.

The rows go with their transaction or user through foreign key cascades. The files are deleted
only after the request's transaction has committed, so a rolled-back delete loses nothing. If the
process dies in between, or a delete fails, the daily sweep (`app/jobs/receipts.py`) finds the
files that no longer have a row.
"""

import uuid
from collections.abc import Collection

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import run_after_commit
from app.modules.receipts import repository
from app.modules.receipts.storage import ReceiptStore


def remove_files_after_commit(
    session: AsyncSession, store: ReceiptStore, receipt_ids: Collection[uuid.UUID]
) -> None:
    if not receipt_ids:
        return

    async def remove() -> None:
        await store.remove(receipt_ids)

    run_after_commit(session, remove)


async def discard_receipts_of_transactions(
    session: AsyncSession, store: ReceiptStore, transaction_ids: Collection[uuid.UUID]
) -> None:
    """Call before deleting transactions: schedules the removal of their receipts' files.

    Locks the transactions first, so a receipt being uploaded right now is either seen here or
    refused, and never left without its row."""
    await repository.lock_transactions(session, transaction_ids)
    receipt_ids = await repository.ids_for_transactions(session, transaction_ids)
    remove_files_after_commit(session, store, receipt_ids)


async def discard_receipts_of_user(
    session: AsyncSession, store: ReceiptStore, user_id: uuid.UUID
) -> None:
    """Call before deleting a user (their receipts go with them)."""
    remove_files_after_commit(session, store, await repository.ids_for_user(session, user_id))
