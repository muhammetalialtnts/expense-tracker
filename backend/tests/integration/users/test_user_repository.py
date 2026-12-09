import uuid

import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.users.errors import EmailAlreadyRegisteredError
from app.modules.users.repository import (
    create_user,
    get_user_by_email,
    get_user_by_id,
    normalize_email,
)
from tests.support.factories import FAKE_PASSWORD_HASH, make_user


@pytest.mark.parametrize(
    ("raw", "expected"),
    [("Ada@Example.COM", "ada@example.com"), ("  bob@example.com\t", "bob@example.com")],
)
def test_normalize_email(raw: str, expected: str) -> None:
    assert normalize_email(raw) == expected


async def test_create_user_stores_normalized_email_and_defaults(db_session: AsyncSession) -> None:
    user = await create_user(
        db_session, email=" Ada@Example.com ", password_hash=FAKE_PASSWORD_HASH, name="Ada"
    )

    assert isinstance(user.id, uuid.UUID)
    assert user.email == "ada@example.com"
    assert user.default_currency == "USD"
    assert user.timezone == "UTC"
    assert user.created_at.tzinfo is not None
    assert user.updated_at == user.created_at


async def test_create_user_with_preferences(db_session: AsyncSession) -> None:
    user = await make_user(db_session, default_currency="TRY", timezone="Europe/Istanbul")

    assert user.default_currency == "TRY"
    assert user.timezone == "Europe/Istanbul"


async def test_duplicate_email_is_rejected_case_insensitively(db_session: AsyncSession) -> None:
    await make_user(db_session, email="ada@example.com")

    with pytest.raises(EmailAlreadyRegisteredError):
        await make_user(db_session, email="ADA@example.com")


async def test_duplicate_email_does_not_break_the_transaction(db_session: AsyncSession) -> None:
    await make_user(db_session, email="ada@example.com")
    with pytest.raises(EmailAlreadyRegisteredError):
        await make_user(db_session, email="ada@example.com")

    # The failed insert ran in a savepoint, so the session can keep working.
    other = await make_user(db_session, email="bob@example.com")
    assert await get_user_by_email(db_session, "bob@example.com") == other


async def test_get_user_by_email_ignores_case_and_whitespace(db_session: AsyncSession) -> None:
    user = await make_user(db_session, email="ada@example.com")

    assert await get_user_by_email(db_session, "  ADA@Example.com ") == user
    assert await get_user_by_email(db_session, "nobody@example.com") is None


async def test_get_user_by_id(db_session: AsyncSession) -> None:
    user = await make_user(db_session)

    assert await get_user_by_id(db_session, user.id) == user
    assert await get_user_by_id(db_session, uuid.uuid4()) is None


@pytest.mark.parametrize(
    ("column", "value", "constraint"),
    [
        ("email", "'Upper@Example.com'", "ck_users_email_lowercase"),
        ("default_currency", "'usd'", "ck_users_default_currency_iso"),
        ("default_currency", "'US'", "ck_users_default_currency_iso"),
    ],
)
async def test_database_constraints_reject_invalid_rows(
    db_session: AsyncSession, column: str, value: str, constraint: str
) -> None:
    columns = {"email": "'raw@example.com'", "password_hash": "'x'", "name": "'Raw'", column: value}
    statement = text(
        f"INSERT INTO users ({', '.join(columns)}) VALUES ({', '.join(columns.values())})"
    )

    with pytest.raises(IntegrityError, match=constraint):
        async with db_session.begin_nested():
            await db_session.execute(statement)
