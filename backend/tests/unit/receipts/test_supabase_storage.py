"""Against a stand-in for Supabase's storage API; no test talks to the real one."""

import json
import uuid
from collections.abc import Callable
from datetime import UTC, datetime

import httpx
import pytest

from app.core.errors import ServiceUnavailableError
from app.modules.receipts.supabase_storage import SupabaseReceiptStore

KEY = "not-a-real-key"
RECEIPT_ID = uuid.UUID(int=7)


def make_store(answer: Callable[[httpx.Request], httpx.Response]) -> SupabaseReceiptStore:
    return SupabaseReceiptStore(
        project_url="https://project.example.com/",
        secret_key=KEY,
        bucket="receipts",
        transport=httpx.MockTransport(answer),
    )


async def test_saves_under_the_receipts_id_with_the_key() -> None:
    seen: list[httpx.Request] = []

    def answer(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json={})

    await make_store(answer).save(RECEIPT_ID, b"content")

    assert str(seen[0].url) == (
        f"https://project.example.com/storage/v1/object/receipts/{RECEIPT_ID.hex}"
    )
    assert seen[0].headers["apikey"] == KEY
    assert seen[0].content == b"content"


async def test_reads_the_content() -> None:
    store = make_store(lambda _: httpx.Response(200, content=b"content"))

    assert await store.read(RECEIPT_ID) == b"content"


@pytest.mark.parametrize(
    "response",
    [
        httpx.Response(404),
        httpx.Response(400, json={"statusCode": "404", "error": "not_found"}),
    ],
)
async def test_a_missing_file_reads_as_none(response: httpx.Response) -> None:
    assert await make_store(lambda _: response).read(RECEIPT_ID) is None


@pytest.mark.parametrize("status", [400, 401, 500])
async def test_other_failures_are_not_mistaken_for_a_missing_file(status: int) -> None:
    store = make_store(lambda _: httpx.Response(status))

    with pytest.raises(ServiceUnavailableError):
        await store.read(RECEIPT_ID)


async def test_a_failed_upload_is_reported() -> None:
    with pytest.raises(ServiceUnavailableError):
        await make_store(lambda _: httpx.Response(500)).save(RECEIPT_ID, b"x")


async def test_a_failed_delete_is_left_for_the_sweep() -> None:
    await make_store(lambda _: httpx.Response(500)).remove([RECEIPT_ID])


async def test_lists_only_old_files_with_our_names() -> None:
    files = [
        {"name": "notes.txt", "created_at": "2026-01-01T00:00:00.000Z"},
        {"name": RECEIPT_ID.hex, "created_at": "2026-01-01T00:00:00.000Z"},
        {"name": uuid.UUID(int=8).hex, "created_at": "2026-01-15T00:00:00.000Z"},
        {"name": "folder", "created_at": None},
    ]
    store = make_store(lambda _: httpx.Response(200, json=files))

    stale = await store.list_stale_names(older_than=datetime(2026, 1, 10, tzinfo=UTC))

    assert stale == [RECEIPT_ID.hex]


async def test_removes_only_files_with_our_names() -> None:
    deleted: list[str] = []

    def answer(request: httpx.Request) -> httpx.Response:
        deleted.extend(json.loads(request.content)["prefixes"])
        return httpx.Response(200, json=[])

    await make_store(answer).remove_names(["notes.txt", RECEIPT_ID.hex])

    assert deleted == [RECEIPT_ID.hex]
