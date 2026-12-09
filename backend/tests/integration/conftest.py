"""Signed-in API clients: `ada` (the main client) and `bob` (a second user, to prove isolation)."""

from collections.abc import AsyncIterator

import pytest
from fastapi import FastAPI
from httpx import AsyncClient

from tests.conftest import make_client
from tests.support.users import sign_up


@pytest.fixture
async def ada(client: AsyncClient) -> AsyncClient:
    await sign_up(client, "ada@example.com", "Ada")
    return client


@pytest.fixture
async def bob(app: FastAPI) -> AsyncIterator[AsyncClient]:
    async with await make_client(app) as other:
        await sign_up(other, "bob@example.com", "Bob")
        yield other
