"""A household's shared expenses, settlements and balances."""

import uuid
from http import HTTPStatus

from fastapi import APIRouter

from app.core.clock import ClockDep
from app.core.db import DbSession
from app.core.openapi import CONFLICT, NOT_FOUND, UNAUTHORIZED, UNPROCESSABLE
from app.core.pagination import Page, PageMeta, PageParamsDep
from app.modules.auth.dependencies import CurrentUser
from app.modules.households import mappers, settlement_service, split_service
from app.modules.households.expense_schemas import (
    BalancesRead,
    SettlementCreate,
    SettlementRead,
    SharedExpenseRead,
)

router = APIRouter(prefix="/households/{household_id}", tags=["households"])


@router.get(
    "/expenses",
    response_model=Page[SharedExpenseRead],
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def list_shared_expenses(
    household_id: uuid.UUID, user: CurrentUser, session: DbSession, page: PageParamsDep
) -> Page[SharedExpenseRead]:
    """Newest first. Only what was shared: a description, amount, date, payer and the shares."""
    found, total = await split_service.list_shared_expenses(
        session, user, household_id, limit=page.page_size, offset=page.offset
    )
    return Page(
        data=[mappers.to_expense_read(view) for view in found],
        meta=PageMeta(page=page.page, page_size=page.page_size, total=total),
    )


@router.get(
    "/expenses/{expense_id}",
    response_model=SharedExpenseRead,
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def get_shared_expense(
    household_id: uuid.UUID, expense_id: uuid.UUID, user: CurrentUser, session: DbSession
) -> SharedExpenseRead:
    return mappers.to_expense_read(
        await split_service.get_shared_expense(session, user, household_id, expense_id)
    )


@router.get(
    "/balances",
    response_model=BalancesRead,
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def get_balances(
    household_id: uuid.UUID, user: CurrentUser, session: DbSession
) -> BalancesRead:
    """Per member and currency: positive means owed money, negative means owing. Each currency
    adds up to zero. `suggestions` is a short list of payments that would settle everything."""
    rows, payments = await settlement_service.get_balances(session, user, household_id)
    return mappers.to_balances_read(rows, payments)


@router.get(
    "/settlements",
    response_model=Page[SettlementRead],
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def list_settlements(
    household_id: uuid.UUID, user: CurrentUser, session: DbSession, page: PageParamsDep
) -> Page[SettlementRead]:
    found, total = await settlement_service.list_settlements(
        session, user, household_id, limit=page.page_size, offset=page.offset
    )
    return Page(
        data=[mappers.to_settlement_read(item) for item in found],
        meta=PageMeta(page=page.page, page_size=page.page_size, total=total),
    )


@router.post(
    "/settlements",
    response_model=SettlementRead,
    status_code=HTTPStatus.CREATED,
    responses={**UNAUTHORIZED, **NOT_FOUND, **UNPROCESSABLE},
)
async def record_settlement(
    household_id: uuid.UUID,
    data: SettlementCreate,
    user: CurrentUser,
    session: DbSession,
    clock: ClockDep,
) -> SettlementRead:
    """Record money one member handed to another. You must be one of the two. No transaction is
    created and no account changes."""
    return mappers.to_settlement_read(
        await settlement_service.record_settlement(session, user, clock, household_id, data)
    )


@router.delete(
    "/settlements/{settlement_id}",
    status_code=HTTPStatus.NO_CONTENT,
    responses={**UNAUTHORIZED, **NOT_FOUND, **CONFLICT},
)
async def delete_settlement(
    household_id: uuid.UUID, settlement_id: uuid.UUID, user: CurrentUser, session: DbSession
) -> None:
    """Only the person who recorded it, and only while both people are still in the household."""
    await settlement_service.delete_settlement(session, user, household_id, settlement_id)
