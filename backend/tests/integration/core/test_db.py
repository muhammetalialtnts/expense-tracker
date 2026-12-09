"""The per-request session commits on success and rolls back when the endpoint raises."""

import pytest
from fastapi import APIRouter, FastAPI
from httpx import AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import DbSession
from app.core.errors import ConflictError

router = APIRouter(prefix="/_test/notes")


@router.post("/{body}", status_code=201)
async def create_note(body: str, session: DbSession) -> None:
    await session.execute(text("INSERT INTO test_notes (body) VALUES (:body)"), {"body": body})


@router.post("/{body}/fail")
async def create_note_then_fail(body: str, session: DbSession) -> None:
    await session.execute(text("INSERT INTO test_notes (body) VALUES (:body)"), {"body": body})
    raise ConflictError("simulated failure after write")


@pytest.fixture(autouse=True)
async def _notes_table(app: FastAPI, db_session: AsyncSession) -> None:
    # A temp table lives on the test connection and disappears with the test's rollback.
    await db_session.execute(text("CREATE TEMP TABLE test_notes (body text NOT NULL)"))
    await db_session.commit()
    app.include_router(router)


async def _stored_notes(session: AsyncSession) -> list[str]:
    result = await session.execute(text("SELECT body FROM test_notes ORDER BY body"))
    return list(result.scalars())


async def test_successful_request_commits(client: AsyncClient, db_session: AsyncSession) -> None:
    response = await client.post("/_test/notes/kept")

    assert response.status_code == 201
    assert await _stored_notes(db_session) == ["kept"]


async def test_failed_request_rolls_back(client: AsyncClient, db_session: AsyncSession) -> None:
    await client.post("/_test/notes/kept")
    response = await client.post("/_test/notes/discarded/fail")

    assert response.status_code == 409
    assert await _stored_notes(db_session) == ["kept"]
