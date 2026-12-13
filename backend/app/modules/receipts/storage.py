"""Where receipt files live: a private folder (here) or Supabase Storage (`supabase_storage.py`).

A file is named only after its receipt's id (`<32 hex characters>`), never after anything a user
typed, so no request can point outside the folder. The blocking disk work runs in a worker thread.
Nothing here serves files: the router sends them, to the owner only.
"""

import asyncio
import logging
import os
import re
import uuid
from collections.abc import Iterable
from datetime import datetime
from pathlib import Path
from typing import Protocol

logger = logging.getLogger(__name__)

PART_SUFFIX = ".part"
# The only names this store ever creates; the sweep ignores everything else in the folder.
_OWN_FILE_NAME = re.compile(rf"^[0-9a-f]{{32}}(?:{re.escape(PART_SUFFIX)})?$")


class ReceiptStore(Protocol):
    async def save(self, receipt_id: uuid.UUID, content: bytes) -> None:
        """Write the whole file or nothing."""

    async def read(self, receipt_id: uuid.UUID) -> bytes | None:
        """The file's content, or `None` if there is no such file."""

    async def remove(self, receipt_ids: Iterable[uuid.UUID]) -> None:
        """Delete files, ignoring ones that are already gone. A file that can't be deleted is
        logged and left for the sweep: a delete that was committed must not fail afterwards."""

    async def list_stale_names(self, *, older_than: datetime) -> list[str]:
        """Names of the files this store created that were last written before `older_than`."""

    async def remove_names(self, names: Iterable[str]) -> None:
        """Delete files by name, for the sweep. Never touches a file this store didn't create."""


class LocalReceiptStore:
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

    async def read(self, receipt_id: uuid.UUID) -> bytes | None:
        try:
            return await asyncio.to_thread(self.path_for(receipt_id).read_bytes)
        except FileNotFoundError:
            return None

    async def remove(self, receipt_ids: Iterable[uuid.UUID]) -> None:
        await asyncio.to_thread(self._remove_sync, list(receipt_ids))

    def _remove_sync(self, receipt_ids: list[uuid.UUID]) -> None:
        for receipt_id in receipt_ids:
            try:
                self.path_for(receipt_id).unlink(missing_ok=True)
            except OSError:
                logger.exception("Could not delete the receipt file %s", receipt_id.hex)

    async def list_stale_names(self, *, older_than: datetime) -> list[str]:
        return await asyncio.to_thread(self._list_stale_sync, older_than.timestamp())

    def _list_stale_sync(self, cutoff: float) -> list[str]:
        if not self._root.is_dir():
            return []
        stale: list[str] = []
        with os.scandir(self._root) as entries:
            for entry in entries:
                if not _OWN_FILE_NAME.match(entry.name) or entry.is_symlink():
                    continue
                if entry.is_file() and entry.stat().st_mtime < cutoff:
                    stale.append(entry.name)
        return stale

    async def remove_names(self, names: Iterable[str]) -> None:
        await asyncio.to_thread(self._remove_names_sync, list(names))

    def _remove_names_sync(self, names: list[str]) -> None:
        for name in names:
            if not _OWN_FILE_NAME.match(name):
                logger.error("Refusing to delete %s: not a receipt file of this store", name)
                continue
            try:
                (self._root / name).unlink(missing_ok=True)
            except OSError:
                logger.exception("Could not delete the stale receipt file %s", name)


def receipt_id_from_file_name(file_name: str) -> uuid.UUID | None:
    """The receipt id a stored file name stands for (`.part` files too), or `None`."""
    if _OWN_FILE_NAME.match(file_name) is None:
        return None
    return uuid.UUID(file_name.removesuffix(PART_SUFFIX))
