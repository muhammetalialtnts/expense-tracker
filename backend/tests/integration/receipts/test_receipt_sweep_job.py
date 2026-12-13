"""The daily sweep deletes files that have no receipt row, and nothing else."""

import os
import uuid
from datetime import timedelta
from pathlib import Path

from fastapi import FastAPI
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.jobs.receipts import SAFE_AGE, run_receipt_sweep_job
from app.modules.receipts.storage import LocalReceiptStore
from tests.integration.conftest import Book
from tests.integration.receipts.conftest import attach, make_expense, stored_files
from tests.support.clock import FrozenClock

type SessionFactory = async_sessionmaker[AsyncSession]


def _write(folder: Path, name: str, *, age: timedelta, clock: FrozenClock) -> Path:
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / name
    path.write_bytes(b"x")
    stamp = (clock.now() - age).timestamp()
    os.utime(path, (stamp, stamp))
    return path


async def test_deletes_old_files_without_a_row_and_keeps_everything_else(
    ada: AsyncClient,
    book: Book,
    app: FastAPI,
    receipts_dir: Path,
    db_session_factory: SessionFactory,
    clock: FrozenClock,
) -> None:
    store: LocalReceiptStore = app.state.receipt_store
    old = SAFE_AGE + timedelta(minutes=1)
    with_row = await attach(ada, await make_expense(ada, book))
    os.utime(store.path_for(uuid.UUID(with_row)), (0, 0))  # old, but a receipt owns it
    orphan = uuid.uuid4().hex
    _write(receipts_dir, orphan, age=old, clock=clock)
    unfinished = uuid.uuid4().hex + ".part"
    _write(receipts_dir, unfinished, age=old, clock=clock)
    young_orphan = uuid.uuid4().hex
    _write(receipts_dir, young_orphan, age=timedelta(hours=1), clock=clock)
    strangers = ["notes.txt", uuid.uuid4().hex.upper(), uuid.uuid4().hex + ".bak"]
    for name in strangers:
        _write(receipts_dir, name, age=old, clock=clock)

    deleted = await run_receipt_sweep_job(store, db_session_factory, clock)

    assert deleted == 2
    assert stored_files(receipts_dir) == sorted(
        [with_row.replace("-", ""), young_orphan, *strangers]
    )


async def test_never_touches_anything_outside_its_folder(
    app: FastAPI, db_session_factory: SessionFactory, clock: FrozenClock, tmp_path: Path
) -> None:
    store: LocalReceiptStore = app.state.receipt_store
    neighbour = _write(tmp_path, uuid.uuid4().hex, age=timedelta(days=30), clock=clock)

    deleted = await run_receipt_sweep_job(store, db_session_factory, clock)

    assert deleted == 0
    assert neighbour.exists()


async def test_a_run_without_a_folder_does_nothing(
    app: FastAPI, db_session_factory: SessionFactory, clock: FrozenClock
) -> None:
    store: LocalReceiptStore = app.state.receipt_store

    assert await run_receipt_sweep_job(store, db_session_factory, clock) == 0
