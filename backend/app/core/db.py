"""Database engine, session factory and the per-request session dependency.

Each request gets one session wrapped in one transaction: it commits when the endpoint returns and
rolls back if anything raises. Services therefore call `session.flush()` when they need generated
values (ids, defaults) and never call `commit()` themselves.
"""

import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from typing import Annotated
from uuid import uuid4

from fastapi import Depends, Request
from sqlalchemy import NullPool, make_url
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

logger = logging.getLogger(__name__)

type SideEffect = Callable[[], Awaitable[None]]

_AFTER_COMMIT_KEY = "after_commit_effects"
_AFTER_ROLLBACK_KEY = "after_rollback_effects"


def run_after_commit(session: AsyncSession, effect: SideEffect) -> None:
    """Run `effect` once the request's transaction has committed (never if it rolls back).

    For things the database can't undo, such as deleting a file: doing them early would lose the
    file when the transaction fails."""
    session.info.setdefault(_AFTER_COMMIT_KEY, []).append(effect)


def run_after_rollback(session: AsyncSession, effect: SideEffect) -> None:
    """Run `effect` if the request's transaction rolls back (never if it commits).

    For cleaning up what was done outside the database before the failure, such as a new file."""
    session.info.setdefault(_AFTER_ROLLBACK_KEY, []).append(effect)


async def _run_effects(session: AsyncSession, key: str) -> None:
    # The transaction has already ended: one failing effect must not hide the outcome of the
    # request, or stop the others. Whatever it leaves behind is for the cleanup jobs.
    for effect in session.info.pop(key, []):
        try:
            await effect()
        except Exception:
            logger.exception("A side effect after the request's transaction failed")


def create_engine(database_url: str, *, transaction_pooler: bool = False) -> AsyncEngine:
    """`transaction_pooler`: the URL points to a pooler that may give every transaction another
    server connection. It keeps the connections, so none are kept here, and prepared statements
    can't be reused: each gets its own name and none are cached."""
    url = async_driver_url(database_url)
    if not transaction_pooler:
        return create_async_engine(url, pool_pre_ping=True)
    return create_async_engine(
        url,
        poolclass=NullPool,
        connect_args={
            # Such a pooler is reached over the internet.
            "ssl": "require",
            "statement_cache_size": 0,
            "prepared_statement_cache_size": 0,
            "prepared_statement_name_func": lambda: f"__asyncpg_{uuid4()}__",
        },
    )


def async_driver_url(database_url: str) -> str:
    """Hosts show plain `postgresql://` addresses; this names the driver the app uses."""
    url = make_url(database_url).set(drivername="postgresql+asyncpg")
    return url.render_as_string(hide_password=False)


def create_session_factory(engine: AsyncEngine) -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(engine, expire_on_commit=False)


async def get_db(request: Request) -> AsyncIterator[AsyncSession]:
    session_factory: async_sessionmaker[AsyncSession] = request.app.state.session_factory
    async with session_factory() as session:
        try:
            async with session.begin():
                yield session
        except BaseException:
            session.info.pop(_AFTER_COMMIT_KEY, None)
            await _run_effects(session, _AFTER_ROLLBACK_KEY)
            raise
        session.info.pop(_AFTER_ROLLBACK_KEY, None)
        await _run_effects(session, _AFTER_COMMIT_KEY)


# "function": commit before the answer goes out. By default FastAPI answers first, and then a client
# that asks again at once may not find what it was just told is saved.
DbSession = Annotated[AsyncSession, Depends(get_db, scope="function")]
