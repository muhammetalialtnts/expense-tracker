"""The daily receipt files sweep: delete files that have no receipt row.

Files can be left behind when the process stops between writing a file and committing its row, or
when deleting a file after a commit fails. A file is only deleted when it is older than
`SAFE_AGE` (an upload in progress is never touched), when its name is one the store created, and
when the database has no receipt with that id. Everything else in the folder is left alone.
"""

import logging
from datetime import timedelta

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.clock import Clock
from app.modules.receipts import repository
from app.modules.receipts.storage import PART_SUFFIX, ReceiptStore, receipt_id_from_file_name

logger = logging.getLogger(__name__)

#: Far longer than any upload or request takes.
SAFE_AGE = timedelta(hours=24)


async def run_receipt_sweep_job(
    store: ReceiptStore, session_factory: async_sessionmaker[AsyncSession], clock: Clock
) -> int:
    """One run; returns how many files it deleted."""
    stale = await store.list_stale_files(older_than=clock.now() - SAFE_AGE)
    ids_by_path = {
        path: receipt_id
        for path in stale
        if (receipt_id := receipt_id_from_file_name(path.name)) is not None
    }
    if not ids_by_path:
        return 0
    async with session_factory() as session, session.begin():
        in_use = await repository.existing_ids(session, set(ids_by_path.values()))
    # A stale `.part` file is an upload that never finished, whatever its id.
    orphans = [
        path
        for path, receipt_id in ids_by_path.items()
        if path.name.endswith(PART_SUFFIX) or receipt_id not in in_use
    ]
    await store.remove_paths(orphans)
    logger.info("Receipt sweep deleted %d files without a receipt", len(orphans))
    return len(orphans)
