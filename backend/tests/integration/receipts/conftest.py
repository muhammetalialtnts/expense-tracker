"""Helpers for receipt tests. Files go to a temporary folder (`settings.receipts_dir`)."""

from collections.abc import AsyncIterator
from pathlib import Path
from typing import Any

import pytest
from fastapi import FastAPI
from httpx import AsyncClient, Response

from tests.integration.conftest import Book, post_json

TRANSACTIONS = "/api/v1/transactions"

JPEG = b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"0" * 64
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 64
WEBP = b"RIFF\x24\x00\x00\x00WEBPVP8 " + b"0" * 64
PDF = b"%PDF-1.7\n" + b"0" * 64


def receipts_url(transaction_id: str, receipt_id: str | None = None) -> str:
    base = f"{TRANSACTIONS}/{transaction_id}/receipts"
    return base if receipt_id is None else f"{base}/{receipt_id}"


async def upload(
    client: AsyncClient,
    transaction_id: str,
    content: bytes | AsyncIterator[bytes] = JPEG,
    *,
    name: str = "lunch.jpg",
    content_type: str | None = "image/jpeg",
) -> Response:
    headers = {} if content_type is None else {"Content-Type": content_type}
    return await client.post(
        receipts_url(transaction_id), content=content, params={"file_name": name}, headers=headers
    )


async def attach(client: AsyncClient, transaction_id: str, content: bytes = JPEG) -> str:
    response = await upload(client, transaction_id, content, content_type=None)
    assert response.status_code == 201, response.text
    receipt_id: str = response.json()["id"]
    return receipt_id


async def make_expense(client: AsyncClient, book: Book, **fields: Any) -> str:
    created = await post_json(
        client,
        TRANSACTIONS,
        {
            "type": "expense",
            "account_id": book.bank,
            "category_id": book.food,
            "amount_minor": 1250,
            "occurred_on": "2026-01-10",
            **fields,
        },
    )
    transaction_id: str = created["id"]
    return transaction_id


@pytest.fixture
def receipts_dir(app: FastAPI) -> Path:
    folder: Path = app.state.settings.receipts_dir
    return folder


def stored_files(folder: Path) -> list[str]:
    """Names of the files in the receipts folder (empty if it was never created)."""
    return sorted(p.name for p in folder.iterdir()) if folder.exists() else []
