import uuid
from http import HTTPStatus
from typing import Annotated

from fastapi import APIRouter, Query

from app.core.db import DbSession
from app.core.openapi import CONFLICT, NOT_FOUND, UNAUTHORIZED
from app.core.pagination import Page, PageMeta, PageParamsDep
from app.modules.accounts import service
from app.modules.accounts.repository import AccountWithBalance
from app.modules.accounts.schemas import AccountCreate, AccountRead, AccountUpdate
from app.modules.auth.dependencies import CurrentUser

router = APIRouter(prefix="/accounts", tags=["accounts"])


def _to_read(found: AccountWithBalance) -> AccountRead:
    account = found.account
    return AccountRead(
        id=account.id,
        name=account.name,
        type=account.type,
        currency=account.currency,
        opening_balance_minor=account.opening_balance_minor,
        current_balance_minor=found.current_balance_minor,
        is_archived=account.is_archived,
        created_at=account.created_at,
        updated_at=account.updated_at,
    )


@router.get("", response_model=Page[AccountRead], responses=UNAUTHORIZED)
async def list_accounts(
    user: CurrentUser,
    session: DbSession,
    page: PageParamsDep,
    include_archived: Annotated[bool, Query()] = False,
) -> Page[AccountRead]:
    """Active accounts first, then archived ones (when requested), each sorted by name."""
    accounts, total = await service.list_accounts(
        session, user, include_archived=include_archived, limit=page.page_size, offset=page.offset
    )
    return Page(
        data=[_to_read(found) for found in accounts],
        meta=PageMeta(page=page.page, page_size=page.page_size, total=total),
    )


@router.post(
    "",
    response_model=AccountRead,
    status_code=HTTPStatus.CREATED,
    responses={**UNAUTHORIZED, **CONFLICT},
)
async def create_account(data: AccountCreate, user: CurrentUser, session: DbSession) -> AccountRead:
    return _to_read(await service.create_account(session, user, data))


@router.get("/{account_id}", response_model=AccountRead, responses={**UNAUTHORIZED, **NOT_FOUND})
async def get_account(account_id: uuid.UUID, user: CurrentUser, session: DbSession) -> AccountRead:
    return _to_read(await service.get_account(session, user, account_id))


@router.patch(
    "/{account_id}",
    response_model=AccountRead,
    responses={**UNAUTHORIZED, **NOT_FOUND, **CONFLICT},
)
async def update_account(
    account_id: uuid.UUID, data: AccountUpdate, user: CurrentUser, session: DbSession
) -> AccountRead:
    return _to_read(await service.update_account(session, user, account_id, data))


@router.delete(
    "/{account_id}",
    status_code=HTTPStatus.NO_CONTENT,
    responses={**UNAUTHORIZED, **NOT_FOUND, **CONFLICT},
)
async def delete_account(account_id: uuid.UUID, user: CurrentUser, session: DbSession) -> None:
    """Fails with 409 if the account has transactions; archive it instead."""
    await service.delete_account(session, user, account_id)
