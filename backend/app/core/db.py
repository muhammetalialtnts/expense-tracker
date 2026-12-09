"""Database engine, session factory and the per-request session dependency.

Each request gets one session wrapped in one transaction: it commits when the endpoint returns and
rolls back if anything raises. Services therefore call `session.flush()` when they need generated
values (ids, defaults) and never call `commit()` themselves.
"""

from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)


def create_engine(database_url: str) -> AsyncEngine:
    return create_async_engine(database_url, pool_pre_ping=True)


def create_session_factory(engine: AsyncEngine) -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(engine, expire_on_commit=False)


async def get_db(request: Request) -> AsyncIterator[AsyncSession]:
    session_factory: async_sessionmaker[AsyncSession] = request.app.state.session_factory
    async with session_factory() as session, session.begin():
        yield session


DbSession = Annotated[AsyncSession, Depends(get_db)]
