"""A client may ask for what it saved as soon as it has the answer, so saving comes first."""

from typing import Any

from fastapi import FastAPI
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.db import DbSession, run_after_commit


async def test_the_answer_goes_out_after_the_commit(
    db_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    steps: list[str] = []
    app = FastAPI()
    app.state.session_factory = db_session_factory

    async def note_commit() -> None:
        steps.append("commit")

    @app.post("/")
    async def save(session: DbSession) -> None:
        run_after_commit(session, note_commit)

    # Straight to the app: httpx only returns once everything is over, which hides the order.
    async def receive() -> dict[str, Any]:
        return {"type": "http.request", "body": b"", "more_body": False}

    async def send(message: Any) -> None:
        steps.append(message["type"])

    scope = {
        "type": "http",
        "http_version": "1.1",
        "method": "POST",
        "scheme": "http",
        "path": "/",
        "raw_path": b"/",
        "root_path": "",
        "query_string": b"",
        "headers": [],
        "client": ("test", 1),
        "server": ("test", 80),
    }
    await app(scope, receive, send)

    assert steps == ["commit", "http.response.start", "http.response.body"]
