"""`/semantic-search`: find transactions, receipts and help in your own words."""

from fastapi import APIRouter, Request

from app.core.clock import ClockDep
from app.core.db import DbSession
from app.core.openapi import RATE_LIMITED, SERVICE_UNAVAILABLE, UNAUTHORIZED
from app.modules.ai.dependencies import AiAccessDep
from app.modules.auth.dependencies import CurrentUser
from app.modules.receipts.dependencies import ReceiptStoreDep
from app.modules.semantic_search import service
from app.modules.semantic_search.schemas import (
    HelpArticleRead,
    ReceiptReadingsCreate,
    ReceiptReadingsRead,
    SemanticSearchCreate,
    SemanticSearchRead,
)
from app.modules.transactions.router import to_transaction_read

router = APIRouter(prefix="/semantic-search", tags=["semantic-search"])

_AI_ERRORS = {**UNAUTHORIZED, **RATE_LIMITED, **SERVICE_UNAVAILABLE}


@router.post("", response_model=SemanticSearchRead, responses=_AI_ERRORS)
async def search_by_meaning(
    data: SemanticSearchCreate,
    request: Request,
    user: CurrentUser,
    session: DbSession,
    access: AiAccessDep,
) -> SemanticSearchRead:
    """Searches the user's own transactions and receipts, and the help texts. One AI use."""
    found = await service.search(
        session,
        request.app.state.session_factory,
        user,
        access,
        query=data.query,
        language=data.language,
    )
    return SemanticSearchRead(
        transactions=[to_transaction_read(view) for view in found.transactions],
        help_articles=[HelpArticleRead.model_validate(item) for item in found.help_articles],
        is_index_complete=found.is_index_complete,
        unread_receipt_count=found.unread_receipt_count,
    )


@router.post("/receipt-readings", response_model=ReceiptReadingsRead, responses=_AI_ERRORS)
async def read_older_receipts(
    data: ReceiptReadingsCreate,
    user: CurrentUser,
    session: DbSession,
    clock: ClockDep,
    access: AiAccessDep,
    store: ReceiptStoreDep,
) -> ReceiptReadingsRead:
    """Reads a few attached receipts the AI has not read yet. One AI use per receipt."""
    read_count, left = await service.read_older_receipts(
        session, user, clock, access, store, data.language
    )
    return ReceiptReadingsRead(read_count=read_count, unread_receipt_count=left)
