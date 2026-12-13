"""`/entry-suggestions`: fill in the transaction form from a receipt or a sentence. The AI only
suggests; nothing here saves a transaction."""

from typing import Annotated

from fastapi import APIRouter, Query, Request

from app.core.clock import ClockDep
from app.core.db import DbSession
from app.core.openapi import RATE_LIMITED, SERVICE_UNAVAILABLE, UNAUTHORIZED, UNPROCESSABLE
from app.domain.localization import Language
from app.modules.ai.dependencies import AiAccessDep
from app.modules.auth.dependencies import CurrentUser
from app.modules.entry_suggestions import service
from app.modules.entry_suggestions.schemas import EntrySuggestionRead, TextSuggestionCreate
from app.modules.receipts.dependencies import read_receipt_body

router = APIRouter(prefix="/entry-suggestions", tags=["entry-suggestions"])

_AI_ERRORS = {**UNAUTHORIZED, **UNPROCESSABLE, **RATE_LIMITED, **SERVICE_UNAVAILABLE}
_RECEIPT_REQUEST_BODY = {
    "required": True,
    "description": "The picture or PDF itself (JPEG, PNG, WebP or PDF, at most 10 MB), not a form.",
    "content": {"application/octet-stream": {"schema": {"type": "string", "format": "binary"}}},
}


@router.post(
    "/receipt",
    response_model=EntrySuggestionRead,
    openapi_extra={"requestBody": _RECEIPT_REQUEST_BODY},
    responses=_AI_ERRORS,
)
async def suggest_from_receipt(
    request: Request,
    user: CurrentUser,
    session: DbSession,
    clock: ClockDep,
    access: AiAccessDep,
    language: Annotated[Language, Query(description="The language of the notes.")] = Language.EN,
) -> EntrySuggestionRead:
    """Reads a receipt and suggests the transaction's fields.

    `422 NOT_A_RECEIPT` if the file is not a receipt. Reading a picture that was read before costs
    no use of the daily limit."""
    content = await read_receipt_body(request)
    return await service.suggest_from_receipt(
        session,
        user,
        clock,
        access,
        content=content,
        declared_content_type=request.headers.get("content-type"),
        language=language,
    )


@router.post("/text", response_model=EntrySuggestionRead, responses=_AI_ERRORS)
async def suggest_from_text(
    data: TextSuggestionCreate,
    user: CurrentUser,
    session: DbSession,
    clock: ClockDep,
    access: AiAccessDep,
) -> EntrySuggestionRead:
    """Turns a sentence such as `450 market dün` into the transaction's fields.

    `422 NOT_AN_ENTRY` if it is no expense or income (transfers are not supported)."""
    return await service.suggest_from_text(
        session, user, clock, access, text=data.text, language=data.language
    )
