import uuid
from http import HTTPStatus
from typing import Annotated

from fastapi import APIRouter, Body, Query

from app.core.clock import ClockDep
from app.core.db import DbSession
from app.core.openapi import CONFLICT, NOT_FOUND, UNAUTHORIZED, UNPROCESSABLE
from app.core.pagination import Page, PageMeta, PageParamsDep
from app.modules.auth.dependencies import CurrentUser
from app.modules.recurring import service
from app.modules.recurring.schemas import (
    RecurringPaymentCreate,
    RecurringPaymentFilters,
    RecurringPaymentPaid,
    RecurringPaymentPay,
    RecurringPaymentRead,
    RecurringPaymentUpdate,
)
from app.modules.transactions.router import to_transaction_read

router = APIRouter(prefix="/recurring", tags=["recurring"])


@router.get("", response_model=Page[RecurringPaymentRead], responses=UNAUTHORIZED)
async def list_recurring_payments(
    user: CurrentUser,
    session: DbSession,
    page: PageParamsDep,
    filters: Annotated[RecurringPaymentFilters, Query()],
) -> Page[RecurringPaymentRead]:
    """Soonest due first; ended payments last."""
    payments, total = await service.list_payments(
        session, user, status=filters.status, limit=page.page_size, offset=page.offset
    )
    return Page(
        data=[RecurringPaymentRead.model_validate(payment) for payment in payments],
        meta=PageMeta(page=page.page, page_size=page.page_size, total=total),
    )


@router.post(
    "",
    response_model=RecurringPaymentRead,
    status_code=HTTPStatus.CREATED,
    responses={**UNAUTHORIZED, **UNPROCESSABLE},
)
async def create_recurring_payment(
    data: RecurringPaymentCreate, user: CurrentUser, session: DbSession, clock: ClockDep
) -> RecurringPaymentRead:
    payment = await service.create_payment(session, user, clock, data)
    return RecurringPaymentRead.model_validate(payment)


@router.get(
    "/{payment_id}",
    response_model=RecurringPaymentRead,
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def get_recurring_payment(
    payment_id: uuid.UUID, user: CurrentUser, session: DbSession
) -> RecurringPaymentRead:
    return RecurringPaymentRead.model_validate(await service.get_payment(session, user, payment_id))


@router.patch(
    "/{payment_id}",
    response_model=RecurringPaymentRead,
    responses={**UNAUTHORIZED, **NOT_FOUND, **UNPROCESSABLE},
)
async def update_recurring_payment(
    payment_id: uuid.UUID,
    data: RecurringPaymentUpdate,
    user: CurrentUser,
    session: DbSession,
    clock: ClockDep,
) -> RecurringPaymentRead:
    payment = await service.update_payment(session, user, clock, payment_id, data)
    return RecurringPaymentRead.model_validate(payment)


@router.delete(
    "/{payment_id}",
    status_code=HTTPStatus.NO_CONTENT,
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def delete_recurring_payment(
    payment_id: uuid.UUID, user: CurrentUser, session: DbSession
) -> None:
    """Transactions it already posted are kept."""
    await service.delete_payment(session, user, payment_id)


@router.post(
    "/{payment_id}/pause",
    response_model=RecurringPaymentRead,
    responses={**UNAUTHORIZED, **NOT_FOUND, **CONFLICT},
)
async def pause_recurring_payment(
    payment_id: uuid.UUID, user: CurrentUser, session: DbSession
) -> RecurringPaymentRead:
    return RecurringPaymentRead.model_validate(
        await service.pause_payment(session, user, payment_id)
    )


@router.post(
    "/{payment_id}/resume",
    response_model=RecurringPaymentRead,
    responses={**UNAUTHORIZED, **NOT_FOUND, **CONFLICT},
)
async def resume_recurring_payment(
    payment_id: uuid.UUID, user: CurrentUser, session: DbSession, clock: ClockDep
) -> RecurringPaymentRead:
    """Occurrences that fell due while paused are skipped."""
    payment = await service.resume_payment(session, user, clock, payment_id)
    return RecurringPaymentRead.model_validate(payment)


@router.post(
    "/{payment_id}/pay",
    response_model=RecurringPaymentPaid,
    status_code=HTTPStatus.CREATED,
    responses={**UNAUTHORIZED, **NOT_FOUND, **CONFLICT, **UNPROCESSABLE},
)
async def pay_recurring_payment(
    payment_id: uuid.UUID,
    user: CurrentUser,
    session: DbSession,
    clock: ClockDep,
    data: Annotated[RecurringPaymentPay | None, Body()] = None,
) -> RecurringPaymentPaid:
    """Record the occurrence at `next_due_date` as a transaction and move to the next one."""
    paid = await service.pay_payment(
        session, user, clock, payment_id, data or RecurringPaymentPay()
    )
    return RecurringPaymentPaid(
        recurring_payment=RecurringPaymentRead.model_validate(paid.payment),
        transaction=to_transaction_read(paid.transaction),
    )
