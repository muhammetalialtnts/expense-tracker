"""Tells open apps that something of theirs changed, over Supabase Realtime (a websocket service).

A signal says only "something changed": no amounts, names or ids. The app then loads its data from
the API as usual, where access is checked. Every user has a topic of their own, whose name can't be
guessed and is given only to them. Without the Supabase settings nothing is sent, and the app
notices changes when it asks again.
"""

import hashlib
import hmac
import logging
import uuid
from collections.abc import Collection

import httpx
from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import run_after_commit

logger = logging.getLogger(__name__)

EVENT = "changed"
#: Identifies the browser tab that made a change, so it can ignore the signal about itself.
CLIENT_ID_HEADER = "X-Client-Id"
#: The change is already saved: a slow service must not hold things up.
REQUEST_TIMEOUT_SECONDS = 3

_SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})
_AFFECTED_USERS_KEY = "live_update_user_ids"


class LiveUpdates:
    def __init__(
        self,
        *,
        project_url: str,
        secret_key: str,
        publishable_key: str,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.project_url = project_url.rstrip("/")
        self.publishable_key = publishable_key
        self._secret = secret_key.encode()
        self._client = httpx.AsyncClient(
            base_url=f"{self.project_url}/realtime/v1",
            headers={"apikey": secret_key},
            timeout=REQUEST_TIMEOUT_SECONDS,
            transport=transport,
        )

    async def aclose(self) -> None:
        await self._client.aclose()

    def topic_of(self, user_id: uuid.UUID) -> str:
        """Whoever knows the topic can listen, so it is derived with the secret key."""
        digest = hmac.new(self._secret, f"live-updates:{user_id}".encode(), hashlib.sha256)
        return f"user-{digest.hexdigest()}"

    async def publish(self, user_ids: Collection[uuid.UUID], *, source: str | None = None) -> None:
        """Best effort: a lost signal only means the app notices the change a bit later."""
        if not user_ids:
            return
        messages = [
            {"topic": self.topic_of(user_id), "event": EVENT, "payload": {"source": source}}
            for user_id in user_ids
        ]
        try:
            response = await self._client.post("/api/broadcast", json={"messages": messages})
            response.raise_for_status()
        except httpx.HTTPError as exc:
            logger.warning("Live update was not sent: %r", exc)


def mark_affected(session: AsyncSession, user_ids: Collection[uuid.UUID]) -> None:
    """These users also see something new once this request's transaction commits."""
    session.info.setdefault(_AFFECTED_USERS_KEY, set()).update(user_ids)


def announce_changes(request: Request, session: AsyncSession, user_id: uuid.UUID) -> None:
    """Signal the user's other devices, and everyone marked, if this request changes something.

    Called once for every signed-in request, so no feature has to remember to do it."""
    live_updates: LiveUpdates | None = request.app.state.live_updates
    if live_updates is None or request.method in _SAFE_METHODS:
        return
    mark_affected(session, [user_id])
    source = _client_id(request)

    async def publish() -> None:
        await live_updates.publish(session.info.get(_AFFECTED_USERS_KEY, set()), source=source)

    run_after_commit(session, publish)


def _client_id(request: Request) -> str | None:
    """Only a UUID is passed on, never other text someone put in the header."""
    try:
        return str(uuid.UUID(request.headers.get(CLIENT_ID_HEADER, "")))
    except ValueError:
        return None
