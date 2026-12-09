"""Create the app's Postgres role and the dev/test databases on a local server. Safe to re-run.

Usage (from `backend/`):  uv run python scripts/create_dbs.py

Reads POSTGRES_ADMIN_URL, DATABASE_URL and TEST_DATABASE_URL from the environment or `backend/.env`.
The admin URL is only used here, to create the role and databases named in the other two URLs.
"""

import asyncio
import re
import sys
from dataclasses import dataclass
from urllib.parse import unquote, urlsplit

import asyncpg
from pydantic import PostgresDsn, ValidationError
from pydantic_settings import BaseSettings, SettingsConfigDict

# Postgres folds unquoted identifiers to lower case; keeping names simple avoids quoting surprises.
IDENTIFIER_PATTERN = re.compile(r"^[a-z_][a-z0-9_]{0,62}$")


class DatabaseSetupSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    postgres_admin_url: PostgresDsn
    database_url: PostgresDsn
    test_database_url: PostgresDsn


@dataclass(frozen=True)
class DatabaseTarget:
    user: str
    password: str
    database: str


def to_asyncpg_url(url: str) -> str:
    """asyncpg only understands plain `postgresql://` URLs, not SQLAlchemy's `+asyncpg` form."""
    return re.sub(r"^postgres(ql)?\+\w+://", "postgresql://", url)


def _validate_identifier(kind: str, name: str) -> str:
    if not IDENTIFIER_PATTERN.fullmatch(name):
        raise ValueError(
            f"Invalid {kind} name {name!r}: use lower-case letters, digits and underscores only"
        )
    return name


def parse_target(url: str) -> DatabaseTarget:
    parts = urlsplit(to_asyncpg_url(url))
    user = unquote(parts.username or "")
    password = unquote(parts.password or "")
    database = parts.path.lstrip("/")
    if not password:
        raise ValueError(f"URL for database {database!r} must include a password")
    return DatabaseTarget(
        user=_validate_identifier("user", user),
        password=password,
        database=_validate_identifier("database", database),
    )


async def _ensure_role(conn: asyncpg.Connection, target: DatabaseTarget) -> None:
    exists = await conn.fetchval("SELECT 1 FROM pg_roles WHERE rolname = $1", target.user)
    # DDL can't take bind parameters, so let Postgres quote the values with format(%I, %L).
    verb = "ALTER" if exists else "CREATE"
    statement = await conn.fetchval(
        f"SELECT format('{verb} ROLE %I WITH LOGIN PASSWORD %L', $1::text, $2::text)",
        target.user,
        target.password,
    )
    await conn.execute(statement)
    print(f"role {target.user}: {'password updated' if exists else 'created'}")


async def _ensure_database(conn: asyncpg.Connection, target: DatabaseTarget) -> None:
    exists = await conn.fetchval("SELECT 1 FROM pg_database WHERE datname = $1", target.database)
    if exists:
        print(f"database {target.database}: already exists")
        return
    statement = await conn.fetchval(
        "SELECT format('CREATE DATABASE %I OWNER %I', $1::text, $2::text)",
        target.database,
        target.user,
    )
    await conn.execute(statement)
    print(f"database {target.database}: created (owner {target.user})")


async def create_databases(settings: DatabaseSetupSettings) -> None:
    targets = [
        parse_target(str(settings.database_url)),
        parse_target(str(settings.test_database_url)),
    ]
    conn = await asyncpg.connect(to_asyncpg_url(str(settings.postgres_admin_url)))
    try:
        for target in targets:
            await _ensure_role(conn, target)
            await _ensure_database(conn, target)
    finally:
        await conn.close()


def main() -> int:
    try:
        settings = DatabaseSetupSettings()
    except ValidationError as exc:
        print(f"error: {exc}\nhint: copy .env.example to .env and fill it in", file=sys.stderr)
        return 1
    try:
        asyncio.run(create_databases(settings))
    except (ValueError, OSError, asyncpg.PostgresError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
