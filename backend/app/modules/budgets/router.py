import uuid
from http import HTTPStatus
from typing import Annotated

from fastapi import APIRouter, Query

from app.core.clock import ClockDep
from app.core.db import DbSession
from app.core.openapi import CONFLICT, NOT_FOUND, UNAUTHORIZED, UNPROCESSABLE
from app.core.pagination import Page, PageMeta, PageParamsDep
from app.domain.budget import budget_progress
from app.modules.auth.dependencies import CurrentUser
from app.modules.budgets import service
from app.modules.budgets.repository import BudgetWithUsage
from app.modules.budgets.schemas import BudgetCreate, BudgetFilters, BudgetRead, BudgetUpdate

router = APIRouter(prefix="/budgets", tags=["budgets"])


def to_budget_read(found: BudgetWithUsage) -> BudgetRead:
    budget = found.budget
    progress = budget_progress(
        amount_minor=budget.amount_minor,
        carried_over_minor=found.carried_over_minor,
        spent_minor=found.spent_minor,
    )
    return BudgetRead(
        id=budget.id,
        category_id=budget.category_id,
        month=budget.month,
        amount_minor=budget.amount_minor,
        currency=budget.currency,
        rollover=budget.rollover,
        repeats=found.repeats,
        carried_over_minor=found.carried_over_minor,
        spent_minor=found.spent_minor,
        remaining_minor=progress.remaining_minor,
        percent_used=progress.percent_used,
        created_at=budget.created_at,
        updated_at=budget.updated_at,
    )


@router.get("", response_model=Page[BudgetRead], responses={**UNAUTHORIZED})
async def list_budgets(
    user: CurrentUser,
    session: DbSession,
    clock: ClockDep,
    page: PageParamsDep,
    filters: Annotated[BudgetFilters, Query()],
) -> Page[BudgetRead]:
    """One month's budgets with what was spent so far, by category name."""
    budgets, total = await service.list_budgets(
        session, user, clock, month=filters.month, limit=page.page_size, offset=page.offset
    )
    return Page(
        data=[to_budget_read(found) for found in budgets],
        meta=PageMeta(page=page.page, page_size=page.page_size, total=total),
    )


@router.post(
    "",
    response_model=BudgetRead,
    status_code=HTTPStatus.CREATED,
    responses={**UNAUTHORIZED, **CONFLICT, **UNPROCESSABLE},
)
async def create_budget(
    data: BudgetCreate, user: CurrentUser, session: DbSession, clock: ClockDep
) -> BudgetRead:
    return to_budget_read(await service.create_budget(session, user, clock, data))


@router.get("/{budget_id}", response_model=BudgetRead, responses={**UNAUTHORIZED, **NOT_FOUND})
async def get_budget(budget_id: uuid.UUID, user: CurrentUser, session: DbSession) -> BudgetRead:
    return to_budget_read(await service.get_budget(session, user, budget_id))


@router.patch(
    "/{budget_id}",
    response_model=BudgetRead,
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def update_budget(
    budget_id: uuid.UUID,
    data: BudgetUpdate,
    user: CurrentUser,
    session: DbSession,
    clock: ClockDep,
) -> BudgetRead:
    return to_budget_read(await service.update_budget(session, user, clock, budget_id, data))


@router.delete(
    "/{budget_id}",
    status_code=HTTPStatus.NO_CONTENT,
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def delete_budget(budget_id: uuid.UUID, user: CurrentUser, session: DbSession) -> None:
    await service.delete_budget(session, user, budget_id)
