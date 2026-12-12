"""The private folder where receipt files live.

A file is named only after its receipt's id (`<32 hex characters>`), never after anything a user
typed, so no request can point outside the folder. The blocking disk work runs in a worker thread.
Nothing here serves files: the router streams them, for the owner only.
"""

import asyncio
import logging
import os
import re
import uuid
from collections.abc import Iterable
from datetime import datetime
from pathlib import Path

logger = logging.getLogger(__name__)

PART_SUFFIX = ".part"
# The only names this store ever creates; the sweep ignores everything else in the folder.
_OWN_FILE_NAME = re.compile(rf"^[0-9a-f]{{32}}(?:{re.escape(PART_SUFFIX)})?$")


class ReceiptStore:
    def __init__(self, root: Path) -> None:
        self._root = root

    def path_for(self, receipt_id: uuid.UUID) -> Path:
        return self._root / receipt_id.hex

    async def save(self, receipt_id: uuid.UUID, content: bytes) -> None:
        """Write the whole file or nothing: it appears under its final name only once complete."""
        await asyncio.to_thread(self._save_sync, receipt_id, content)

    def _save_sync(self, receipt_id: uuid.UUID, content: bytes) -> None:
        self._root.mkdir(parents=True, exist_ok=True)
        final_path = self.path_for(receipt_id)
        partial_path = final_path.with_name(final_path.name + PART_SUFFIX)
        try:
            partial_path.write_bytes(content)
            partial_path.replace(final_path)
        except BaseException:
            partial_path.unlink(missing_ok=True)
            raise

    async def exists(self, receipt_id: uuid.UUID) -> bool:
        return await asyncio.to_thread(self.path_for(receipt_id).is_file)

    async def remove(self, receipt_ids: Iterable[uuid.UUID]) -> None:
        """Delete files, ignoring ones that are already gone. A file that can't be deleted is
        logged and left for the sweep: a delete that was committed must not fail afterwards."""
        await asyncio.to_thread(self._remove_sync, list(receipt_ids))

    def _remove_sync(self, receipt_ids: list[uuid.UUID]) -> None:
        for receipt_id in receipt_ids:
            try:
                self.path_for(receipt_id).unlink(missing_ok=True)
            except OSError:
                logger.exception("Could not delete the receipt file %s", receipt_id.hex)

    async def list_stale_files(self, *, older_than: datetime) -> list[Path]:
        """Files this store created that were last written before `older_than`."""
        return await asyncio.to_thread(self._list_stale_sync, older_than.timestamp())

    def _list_stale_sync(self, cutoff: float) -> list[Path]:
        if not self._root.is_dir():
            return []
        stale: list[Path] = []
        with os.scandir(self._root) as entries:
            for entry in entries:
                if not _OWN_FILE_NAME.match(entry.name) or entry.is_symlink():
                    continue
                if entry.is_file() and entry.stat().st_mtime < cutoff:
                    stale.append(Path(entry.path))
        return stale

    async def remove_paths(self, paths: Iterable[Path]) -> None:
        await asyncio.to_thread(self._remove_paths_sync, list(paths))

    def _remove_paths_sync(self, paths: list[Path]) -> None:
        for path in paths:
            # Only files directly inside the folder with a name the store created.
            if path.parent != self._root or not _OWN_FILE_NAME.match(path.name):
                logger.error("Refusing to delete %s: not a receipt file of this store", path)
                continue
            try:
                path.unlink(missing_ok=True)
            except OSError:
                logger.exception("Could not delete the stale receipt file %s", path.name)


def receipt_id_from_file_name(file_name: str) -> uuid.UUID | None:
    """The receipt id a stored file name stands for (`.part` files too), or `None`."""
    if _OWN_FILE_NAME.match(file_name) is None:
        return None
    return uuid.UUID(file_name.removesuffix(PART_SUFFIX))
