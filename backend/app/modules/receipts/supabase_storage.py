"""Receipt files in a private Supabase Storage bucket, for hosts without a disk that lasts.

Only the API has the key. Files are named like in the local folder: after the receipt's id.
"""

import logging
import uuid
from collections.abc import Iterable
from datetime import datetime
from http import HTTPStatus
from typing import Any

import httpx

from app.core.errors import ServiceUnavailableError
from app.modules.receipts.storage import receipt_id_from_file_name

logger = logging.getLogger(__name__)

REQUEST_TIMEOUT_SECONDS = 20
LIST_PAGE_SIZE = 1000


class SupabaseReceiptStore:
    def __init__(
        self,
        *,
        project_url: str,
        secret_key: str,
        bucket: str,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._bucket = bucket
        self._client = httpx.AsyncClient(
            base_url=f"{project_url.rstrip('/')}/storage/v1",
            headers={"apikey": secret_key, "Authorization": f"Bearer {secret_key}"},
            timeout=REQUEST_TIMEOUT_SECONDS,
            transport=transport,
        )

    async def aclose(self) -> None:
        await self._client.aclose()

    async def save(self, receipt_id: uuid.UUID, content: bytes) -> None:
        # The detected type is kept in the database; nobody opens the file from the bucket.
        headers = {"Content-Type": "application/octet-stream"}
        path = f"/object/{self._bucket}/{receipt_id.hex}"
        await self._request("POST", path, content=content, headers=headers)

    async def read(self, receipt_id: uuid.UUID) -> bytes | None:
        path = f"/object/authenticated/{self._bucket}/{receipt_id.hex}"
        try:
            response = await self._client.get(path)
            if _is_missing(response):
                return None
            response.raise_for_status()
        except httpx.HTTPError as exc:
            raise _unavailable(exc) from exc
        return response.content

    async def remove(self, receipt_ids: Iterable[uuid.UUID]) -> None:
        await self._delete([receipt_id.hex for receipt_id in receipt_ids])

    async def list_stale_names(self, *, older_than: datetime) -> list[str]:
        stale: list[str] = []
        offset = 0
        while True:
            response = await self._request(
                "POST",
                f"/object/list/{self._bucket}",
                json={
                    "prefix": "",
                    "limit": LIST_PAGE_SIZE,
                    "offset": offset,
                    "sortBy": {"column": "created_at", "order": "asc"},
                },
            )
            page: list[dict[str, Any]] = response.json()  # Any: JSON of an outside service
            old = [f["name"] for f in page if _was_created_before(f, older_than)]
            stale += [name for name in old if receipt_id_from_file_name(name) is not None]
            # Oldest first: after the first young file there are only young ones.
            if len(page) < LIST_PAGE_SIZE or len(old) < len(page):
                return stale
            offset += LIST_PAGE_SIZE

    async def remove_names(self, names: Iterable[str]) -> None:
        await self._delete([n for n in names if receipt_id_from_file_name(n) is not None])

    async def _delete(self, names: list[str]) -> None:
        """Failures are only logged: the sweep tries again."""
        for start in range(0, len(names), LIST_PAGE_SIZE):
            batch = names[start : start + LIST_PAGE_SIZE]
            try:
                await self._request("DELETE", f"/object/{self._bucket}", json={"prefixes": batch})
            except ServiceUnavailableError:
                logger.exception("Could not delete %d receipt files", len(batch))

    async def _request(
        self,
        method: str,
        path: str,
        *,
        json: dict[str, object] | None = None,
        content: bytes | None = None,
        headers: dict[str, str] | None = None,
    ) -> httpx.Response:
        try:
            response = await self._client.request(
                method, path, json=json, content=content, headers=headers
            )
            return response.raise_for_status()
        except httpx.HTTPError as exc:
            raise _unavailable(exc) from exc


def _unavailable(exc: httpx.HTTPError) -> ServiceUnavailableError:
    logger.warning("Supabase Storage failed: %s", exc)
    return ServiceUnavailableError("The receipt files can't be reached right now")


def _is_missing(response: httpx.Response) -> bool:
    """Supabase answers `400` for a missing file, with the real status in the body."""
    if response.status_code == HTTPStatus.NOT_FOUND:
        return True
    if response.status_code != HTTPStatus.BAD_REQUEST:
        return False
    try:
        return str(response.json().get("statusCode")) == str(HTTPStatus.NOT_FOUND.value)
    except (ValueError, AttributeError):
        return False


def _was_created_before(file: dict[str, Any], moment: datetime) -> bool:
    # Folders, which this app never makes, are listed without a date.
    created_at = file.get("created_at")
    return isinstance(created_at, str) and datetime.fromisoformat(created_at) < moment
