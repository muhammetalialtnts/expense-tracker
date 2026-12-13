import os
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from app.modules.receipts.storage import LocalReceiptStore, receipt_id_from_file_name


def test_files_are_named_only_after_the_id(tmp_path: Path) -> None:
    receipt_id = uuid.uuid4()

    path = LocalReceiptStore(tmp_path).path_for(receipt_id)

    assert path == tmp_path / receipt_id.hex
    assert path.parent == tmp_path


async def test_save_creates_the_folder_and_leaves_no_partial_file(tmp_path: Path) -> None:
    store = LocalReceiptStore(tmp_path / "deep" / "receipts")
    receipt_id = uuid.uuid4()

    await store.save(receipt_id, b"content")

    assert store.path_for(receipt_id).read_bytes() == b"content"
    assert [p.name for p in store.path_for(receipt_id).parent.iterdir()] == [receipt_id.hex]


async def test_remove_ignores_files_that_are_already_gone(tmp_path: Path) -> None:
    store = LocalReceiptStore(tmp_path)
    kept, gone = uuid.uuid4(), uuid.uuid4()
    await store.save(kept, b"x")
    await store.save(gone, b"x")

    await store.remove([gone, uuid.uuid4()])

    assert await store.read(kept) == b"x"
    assert await store.read(gone) is None


async def test_remove_names_only_touches_files_the_store_created(tmp_path: Path) -> None:
    store = LocalReceiptStore(tmp_path / "receipts")
    receipt_id = uuid.uuid4()
    await store.save(receipt_id, b"x")
    stranger = tmp_path / "receipts" / "notes.txt"
    stranger.write_text("mine")
    outside = tmp_path / uuid.uuid4().hex
    outside.write_text("not in the folder")

    await store.remove_names([stranger.name, f"../{outside.name}", receipt_id.hex])

    assert stranger.exists()
    assert outside.exists()
    assert not store.path_for(receipt_id).exists()


async def test_stale_files_are_only_the_old_ones_with_our_names(tmp_path: Path) -> None:
    store = LocalReceiptStore(tmp_path)
    now = datetime(2026, 1, 15, 12, tzinfo=UTC)
    old, young = uuid.uuid4(), uuid.uuid4()
    for receipt_id, age in ((old, timedelta(days=2)), (young, timedelta(minutes=5))):
        await store.save(receipt_id, b"x")
        stamp = (now - age).timestamp()
        os.utime(store.path_for(receipt_id), (stamp, stamp))
    for name in ("notes.txt", uuid.uuid4().hex.upper(), uuid.uuid4().hex + ".bak"):
        (tmp_path / name).write_text("x")
        os.utime(tmp_path / name, (0, 0))
    (tmp_path / uuid.uuid4().hex.replace("a", "b")).mkdir()  # a folder, even with a good name

    stale = await store.list_stale_names(older_than=now - timedelta(hours=24))

    assert stale == [old.hex]


async def test_a_missing_folder_has_no_stale_files(tmp_path: Path) -> None:
    store = LocalReceiptStore(tmp_path / "nothing-here")

    assert await store.list_stale_names(older_than=datetime.now(UTC)) == []


@pytest.mark.parametrize(
    ("name", "is_ours"),
    [
        (uuid.uuid4().hex, True),
        (uuid.uuid4().hex + ".part", True),
        (str(uuid.uuid4()), False),
        ("..", False),
        ("a" * 32, True),
        ("A" * 32, False),
        ("a" * 31, False),
        ("a" * 32 + "/../x", False),
    ],
)
def test_recognises_only_its_own_file_names(name: str, is_ours: bool) -> None:
    assert (receipt_id_from_file_name(name) is not None) is is_ours
