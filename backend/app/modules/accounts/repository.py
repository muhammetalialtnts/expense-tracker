"""Database access for accounts. Every query is scoped to one user."""

import uuid
from dataclasses import dataclass

from sqlalchemy import ColumnElement, Select, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Account
from app.modules.transactions import repository as transactions

NAME_UNIQUE_CONSTRAINT = "uq_accounts_user_id_name"


class DuplicateAccountNameError(Exception):
    pass


@dataclass(frozen=True)
class AccountWithBalance:
    account: Account
    current_balance_minor: int


def _current_balance() -> ColumnElement[int]:
    """Opening balance plus the net of the account's transactions, as one SQL expression, so lists
    never compute balances row by row in Python."""
    total = Account.opening_balance_minor + transactions.signed_amount_sum(Account.id)
    return total.label("current_balance_minor")


def _with_balance(user_id: uuid.UUID) -> Select[Account, int]:
    return select(Account, _current_balance()).where(Account.user_id == user_id)


async def list_accounts(
    session: AsyncSession,
    user_id: uuid.UUID,
    *,
    include_archived: bool,
    limit: int,
    offset: int,
) -> tuple[list[AccountWithBalance], int]:
    """One page of accounts (active first, then by name) and the total count."""
    filters = [Account.user_id == user_id]
    if not include_archived:
        filters.append(Account.is_archived.is_(False))

    total = (
        await session.execute(select(func.count()).select_from(Account).where(*filters))
    ).scalar_one()
    rows = await session.execute(
        _with_balance(user_id)
        .where(*filters)
        .order_by(Account.is_archived, func.lower(Account.name), Account.id)
        .limit(limit)
        .offset(offset)
    )
    return [AccountWithBalance(account, balance) for account, balance in rows], total


async def get_account(
    session: AsyncSession, user_id: uuid.UUID, account_id: uuid.UUID
) -> AccountWithBalance | None:
    row = (
        await session.execute(_with_balance(user_id).where(Account.id == account_id))
    ).one_or_none()
    if row is None:
        return None
    account, balance = row
    return AccountWithBalance(account, balance)


async def save_account(session: AsyncSession, account: Account) -> None:
    """Insert or flush changes, turning a duplicate name into DuplicateAccountNameError."""
    try:
        # A savepoint, so a duplicate name doesn't abort the request's whole transaction.
        async with session.begin_nested():
            session.add(account)
    except IntegrityError as exc:
        if NAME_UNIQUE_CONSTRAINT in str(exc.orig):
            raise DuplicateAccountNameError from exc
        raise


async def delete_account(session: AsyncSession, account: Account) -> None:
    await session.delete(account)
    await session.flush()
