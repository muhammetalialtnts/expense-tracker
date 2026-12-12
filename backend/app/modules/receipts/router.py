"""Receipt endpoints, nested under the transaction they belong to.

Uploads send the file itself as the request body (no multipart form): the body is read in chunks
and stops at the size limit, so an oversized upload is refused without being stored in memory.
"""

import uuid
from http import HTTPStatus
from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, Query, Request
from fastapi.responses import FileResponse

from app.core.db import DbSession
from app.core.openapi import NOT_FOUND, UNAUTHORIZED, UNPROCESSABLE
from app.domain.receipts import MAX_RECEIPT_BYTES
from app.models import Receipt
from app.modules.auth.dependencies import CurrentUser
from app.modules.receipts import service
from app.modules.receipts.dependencies import ReceiptStoreDep
from app.modules.receipts.errors import ReceiptTooLargeError
from app.modules.receipts.schemas import ReceiptRead

router = APIRouter(prefix="/transactions/{transaction_id}/receipts", tags=["receipts"])

# What the browser must not do with a downloaded receipt: sniff its type, cache it, or run
# anything in it if it is ever opened directly.
_DOWNLOAD_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, no-store",
    "Content-Security-Policy": "default-src 'none'; sandbox",
}
_FILE_NAME_QUERY_MAX_LENGTH = 255
_UPLOAD_REQUEST_BODY = {
    "required": True,
    "description": "The file itself (JPEG, PNG, WebP or PDF, at most 10 MB), not a form.",
    "content": {"application/octet-stream": {"schema": {"type": "string", "format": "binary"}}},
}


def _to_read(receipt: Receipt) -> ReceiptRead:
    return ReceiptRead(
        id=receipt.id,
        transaction_id=receipt.transaction_id,
        file_name=receipt.file_name,
        content_type=receipt.content_type,
        size_bytes=receipt.size_bytes,
        created_at=receipt.created_at,
    )


def _content_disposition(file_name: str) -> str:
    """`attachment` with an ASCII fallback name and the real name in the RFC 5987 form."""
    ascii_name = file_name.encode("ascii", "replace").decode("ascii").replace("?", "_")
    return f"attachment; filename=\"{ascii_name}\"; filename*=UTF-8''{quote(file_name, safe='')}"


def _declared_size(request: Request) -> int | None:
    declared = request.headers.get("content-length", "")
    return int(declared) if declared.isascii() and declared.isdigit() else None


@router.get("", response_model=list[ReceiptRead], responses={**UNAUTHORIZED, **NOT_FOUND})
async def list_receipts(
    transaction_id: uuid.UUID, user: CurrentUser, session: DbSession
) -> list[ReceiptRead]:
    return [_to_read(r) for r in await service.list_receipts(session, user, transaction_id)]


@router.post(
    "",
    response_model=ReceiptRead,
    status_code=HTTPStatus.CREATED,
    openapi_extra={"requestBody": _UPLOAD_REQUEST_BODY},
    responses={**UNAUTHORIZED, **NOT_FOUND, **UNPROCESSABLE},
)
async def upload_receipt(
    transaction_id: uuid.UUID,
    request: Request,
    user: CurrentUser,
    session: DbSession,
    store: ReceiptStoreDep,
    file_name: Annotated[
        str, Query(max_length=_FILE_NAME_QUERY_MAX_LENGTH, description="The file's own name.")
    ] = "",
) -> ReceiptRead:
    """Attach a JPEG, PNG, WebP or PDF (at most 10 MB, at most 5 per transaction).

    The type is detected from the file's content. Refuses with `413` (too large), `415` (not a
    supported type, or not the type the `Content-Type` header says), `409` (limit reached)."""
    declared_size = _declared_size(request)
    if declared_size is not None and declared_size > MAX_RECEIPT_BYTES:
        raise ReceiptTooLargeError
    content = await service.read_limited(request.stream())
    receipt = await service.add_receipt(
        session,
        user,
        store,
        transaction_id,
        content=content,
        file_name=file_name,
        declared_content_type=request.headers.get("content-type"),
    )
    return _to_read(receipt)


@router.get(
    "/{receipt_id}",
    response_class=FileResponse,
    responses={
        200: {"content": {"application/octet-stream": {}}, "description": "The file."},
        **UNAUTHORIZED,
        **NOT_FOUND,
    },
)
async def download_receipt(
    transaction_id: uuid.UUID,
    receipt_id: uuid.UUID,
    user: CurrentUser,
    session: DbSession,
    store: ReceiptStoreDep,
) -> FileResponse:
    """The file, for its owner only, with the type that was detected when it was uploaded."""
    receipt = await service.open_receipt(session, user, store, transaction_id, receipt_id)
    headers = {**_DOWNLOAD_HEADERS, "Content-Disposition": _content_disposition(receipt.file_name)}
    return FileResponse(
        store.path_for(receipt.id), media_type=receipt.content_type, headers=headers
    )


@router.delete(
    "/{receipt_id}",
    status_code=HTTPStatus.NO_CONTENT,
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def delete_receipt(
    transaction_id: uuid.UUID,
    receipt_id: uuid.UUID,
    user: CurrentUser,
    session: DbSession,
    store: ReceiptStoreDep,
) -> None:
    await service.delete_receipt(session, user, store, transaction_id, receipt_id)
