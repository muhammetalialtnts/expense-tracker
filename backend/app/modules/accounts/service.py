"""Account CRUD for the signed-in user. Another user's account behaves as if it doesn't exist."""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Account, User
from app.modules.accounts import repository
from app.modules.accounts.errors import (
    AccountHasRecurringPaymentsError,
    AccountHasTransactionsError,
    AccountNameTakenError,
    AccountNotFoundError,
)
from app.modules.accounts.repository import AccountWithBalance, DuplicateAccountNameError
from app.modules.accounts.schemas import AccountCreate, AccountUpdate
from app.modules.recurring import repository as recurring
from app.modules.transactions import repository as transactions


async def _get_or_404(
    session: AsyncSession, user: User, account_id: uuid.UUID
) -> AccountWithBalance:
    found = await repository.get_account(session, user.id, account_id)
    if found is None:
        raise AccountNotFoundError
    return found


async def _save(session: AsyncSession, account: Account) -> None:
    try:
        await repository.save_account(session, account)
    except DuplicateAccountNameError as exc:
        raise AccountNameTakenError from exc


async def list_accounts(
    session: AsyncSession, user: User, *, include_archived: bool, limit: int, offset: int
) -> tuple[list[AccountWithBalance], int]:
    return await repository.list_accounts(
        session, user.id, include_archived=include_archived, limit=limit, offset=offset
    )


async def get_account(
    session: AsyncSession, user: User, account_id: uuid.UUID
) -> AccountWithBalance:
    return await _get_or_404(session, user, account_id)


async def create_account(
    session: AsyncSession, user: User, data: AccountCreate
) -> AccountWithBalance:
    account = Account(user_id=user.id, **data.model_dump())
    await _save(session, account)
    return await _get_or_404(session, user, account.id)


async def update_account(
    session: AsyncSession, user: User, account_id: uuid.UUID, data: AccountUpdate
) -> AccountWithBalance:
    """Apply only the fields the client sent."""
    account = (await _get_or_404(session, user, account_id)).account
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(account, field, value)
    await _save(session, account)
    # `updated_at` is set by the database, so reload the row rather than leave it expired.
    await session.refresh(account)
    return await _get_or_404(session, user, account_id)


async def delete_account(session: AsyncSession, user: User, account_id: uuid.UUID) -> None:
    """Only accounts without transactions can be deleted, so history is never lost by accident."""
    account = (await _get_or_404(session, user, account_id)).account
    if await transactions.account_has_transactions(session, account.id):
        raise AccountHasTransactionsError
    if await recurring.account_has_payments(session, account.id):
        raise AccountHasRecurringPaymentsError
    await repository.delete_account(session, account)
