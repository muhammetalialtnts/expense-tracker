import uuid
from http import HTTPStatus

from fastapi import APIRouter

from app.core.db import DbSession
from app.core.openapi import CONFLICT, NOT_FOUND, UNAUTHORIZED, UNPROCESSABLE
from app.modules.auth.dependencies import CurrentUser
from app.modules.households import mappers, split_service
from app.modules.households.expense_schemas import SharedExpenseRead, SplitWrite

router = APIRouter(prefix="/transactions/{transaction_id}/split", tags=["households"])


@router.get(
    "",
    response_model=SharedExpenseRead,
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def get_split(
    transaction_id: uuid.UUID, user: CurrentUser, session: DbSession
) -> SharedExpenseRead:
    """The split of your own transaction. `404 SPLIT_NOT_FOUND` when it isn't split."""
    return mappers.to_expense_read(await split_service.get_split(session, user, transaction_id))


@router.put(
    "",
    response_model=SharedExpenseRead,
    responses={**UNAUTHORIZED, **NOT_FOUND, **CONFLICT, **UNPROCESSABLE},
)
async def save_split(
    transaction_id: uuid.UUID, data: SplitWrite, user: CurrentUser, session: DbSession
) -> SharedExpenseRead:
    """Split your own expense with a household you are in, or replace its existing split. You
    are the payer. The amount, currency and date always follow the transaction."""
    return mappers.to_expense_read(
        await split_service.save_split(session, user, transaction_id, data)
    )


@router.delete(
    "",
    status_code=HTTPStatus.NO_CONTENT,
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def remove_split(transaction_id: uuid.UUID, user: CurrentUser, session: DbSession) -> None:
    await split_service.remove_split(session, user, transaction_id)
