import uuid
from http import HTTPStatus
from typing import Annotated

from fastapi import APIRouter, Query
from fastapi.responses import StreamingResponse

from app.core.clock import ClockDep
from app.core.db import DbSession
from app.core.openapi import NOT_FOUND, UNAUTHORIZED, UNPROCESSABLE
from app.core.pagination import Page, PageMeta, PageParamsDep
from app.domain.dates import parse_timezone, today_in
from app.models import EntryType
from app.modules.auth.dependencies import CurrentUser
from app.modules.receipts.dependencies import ReceiptStoreDep
from app.modules.tags.schemas import TagSummary
from app.modules.transactions import service
from app.modules.transactions.export import export_filename, iter_csv
from app.modules.transactions.repository import TransactionView
from app.modules.transactions.schemas import (
    TransactionCreate,
    TransactionFilters,
    TransactionRead,
    TransactionType,
    TransactionUpdate,
)

router = APIRouter(prefix="/transactions", tags=["transactions"])

_API_TYPES = {
    EntryType.EXPENSE: TransactionType.EXPENSE,
    EntryType.INCOME: TransactionType.INCOME,
    EntryType.TRANSFER_OUT: TransactionType.TRANSFER,
    EntryType.REPAYMENT: TransactionType.REPAYMENT,
}


def to_transaction_read(view: TransactionView) -> TransactionRead:
    """API shape of a transaction (also used by the recurring payments router)."""
    entry = view.entry
    return TransactionRead(
        id=entry.id,
        type=_API_TYPES[entry.type],
        account_id=entry.account_id,
        to_account_id=view.to_account_id,
        category_id=entry.category_id,
        amount_minor=entry.amount_minor,
        currency=entry.currency,
        occurred_on=entry.occurred_on,
        payee=entry.payee,
        note=entry.note,
        recurring_payment_id=entry.recurring_payment_id,
        occurrence_date=entry.occurrence_date,
        tags=[TagSummary.model_validate(tag) for tag in view.tags],
        receipt_count=view.receipt_count,
        created_at=entry.created_at,
        updated_at=entry.updated_at,
    )


@router.get("", response_model=Page[TransactionRead], responses=UNAUTHORIZED)
async def list_transactions(
    user: CurrentUser,
    session: DbSession,
    page: PageParamsDep,
    filters: Annotated[TransactionFilters, Query()],
) -> Page[TransactionRead]:
    """Transfers appear once, from the source account's side, with `to_account_id` set."""
    views, total = await service.list_transactions(
        session, user, filters, limit=page.page_size, offset=page.offset
    )
    return Page(
        data=[to_transaction_read(view) for view in views],
        meta=PageMeta(page=page.page, page_size=page.page_size, total=total),
    )


CSV_MEDIA_TYPE = "text/csv"


@router.get(
    "/export.csv",
    response_class=StreamingResponse,
    responses={
        200: {"content": {CSV_MEDIA_TYPE: {}}, "description": "The transactions as CSV."},
        **UNAUTHORIZED,
    },
)
async def export_transactions(
    user: CurrentUser,
    session: DbSession,
    clock: ClockDep,
    filters: Annotated[TransactionFilters, Query()],
) -> StreamingResponse:
    """All transactions matching the list's filters (no paging), as a CSV file for spreadsheets.

    Columns: date, type, amount (positive; the direction is in `type`), currency, account,
    to_account (transfers), category ("Parent > Child"), payee, note, tags (names joined
    with "; "). UTF-8 with a BOM."""
    # Rows are read here, inside the request's transaction; only the text is streamed.
    rows = await service.list_export_rows(session, user, filters)
    today = today_in(parse_timezone(user.timezone), clock.now())
    filename = export_filename(today, filters.date_from, filters.date_to)
    return StreamingResponse(
        iter_csv(rows),
        media_type=f"{CSV_MEDIA_TYPE}; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post(
    "",
    response_model=TransactionRead,
    status_code=HTTPStatus.CREATED,
    responses={**UNAUTHORIZED, **UNPROCESSABLE},
)
async def create_transaction(
    data: TransactionCreate, user: CurrentUser, session: DbSession
) -> TransactionRead:
    return to_transaction_read(await service.create_transaction(session, user, data))


@router.get(
    "/{transaction_id}",
    response_model=TransactionRead,
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def get_transaction(
    transaction_id: uuid.UUID, user: CurrentUser, session: DbSession
) -> TransactionRead:
    return to_transaction_read(await service.get_transaction(session, user, transaction_id))


@router.patch(
    "/{transaction_id}",
    response_model=TransactionRead,
    responses={**UNAUTHORIZED, **NOT_FOUND, **UNPROCESSABLE},
)
async def update_transaction(
    transaction_id: uuid.UUID, data: TransactionUpdate, user: CurrentUser, session: DbSession
) -> TransactionRead:
    return to_transaction_read(
        await service.update_transaction(session, user, transaction_id, data)
    )


@router.delete(
    "/{transaction_id}",
    status_code=HTTPStatus.NO_CONTENT,
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def delete_transaction(
    transaction_id: uuid.UUID, user: CurrentUser, session: DbSession, store: ReceiptStoreDep
) -> None:
    """Deleting a transfer removes both sides. Its receipts are deleted too."""
    await service.delete_transaction(session, user, store, transaction_id)
