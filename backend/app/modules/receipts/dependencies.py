from typing import Annotated

from fastapi import Depends, Request

from app.core.config import Settings
from app.modules.receipts import service
from app.modules.receipts.errors import ReceiptTooLargeError
from app.modules.receipts.storage import ReceiptStore


def get_receipt_store(request: Request) -> ReceiptStore:
    store: ReceiptStore = request.app.state.receipt_store
    return store


ReceiptStoreDep = Annotated[ReceiptStore, Depends(get_receipt_store)]


def _declared_size(request: Request) -> int | None:
    declared = request.headers.get("content-length", "")
    return int(declared) if declared.isascii() and declared.isdigit() else None


async def read_receipt_body(request: Request) -> bytes:
    """The file sent as the whole request body, refused as soon as it is known to be too large."""
    settings: Settings = request.app.state.settings
    limit = settings.receipt_max_bytes
    declared_size = _declared_size(request)
    if declared_size is not None and declared_size > limit:
        raise ReceiptTooLargeError(limit)
    return await service.read_limited(request.stream(), limit=limit)
