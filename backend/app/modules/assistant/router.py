"""`/assistant`: questions about your own money, and a written summary of a month."""

from typing import Annotated

from fastapi import APIRouter, Query, Request

from app.core.clock import ClockDep
from app.core.db import DbSession
from app.core.openapi import RATE_LIMITED, SERVICE_UNAVAILABLE, UNAUTHORIZED, UNPROCESSABLE
from app.modules.ai.dependencies import AiAccessDep
from app.modules.assistant import service, summary_service
from app.modules.assistant.schemas import AssistantAnswer, AssistantMessageCreate
from app.modules.assistant.summary_schemas import (
    MonthlySummaryCreate,
    MonthlySummaryFilters,
    MonthlySummaryRead,
)
from app.modules.assistant.tools import default_registry
from app.modules.auth.dependencies import CurrentUser

router = APIRouter(prefix="/assistant", tags=["assistant"])


@router.post(
    "/messages",
    response_model=AssistantAnswer,
    responses={**UNAUTHORIZED, **UNPROCESSABLE, **RATE_LIMITED, **SERVICE_UNAVAILABLE},
)
async def ask_assistant(
    data: AssistantMessageCreate,
    request: Request,
    user: CurrentUser,
    session: DbSession,
    clock: ClockDep,
    access: AiAccessDep,
) -> AssistantAnswer:
    """Answers a question about the user's money. The conversation is kept in the browser and sent
    along; the server stores none of it. Counts as one AI use."""
    answer = await service.answer_question(
        session,
        user,
        clock,
        access,
        default_registry(),
        data,
        request.app.state.session_factory,
    )
    return AssistantAnswer(answer=answer)


@router.get(
    "/monthly-summaries", response_model=MonthlySummaryRead | None, responses={**UNAUTHORIZED}
)
async def get_monthly_summary(
    filters: Annotated[MonthlySummaryFilters, Query()], user: CurrentUser, session: DbSession
) -> MonthlySummaryRead | None:
    """The summary written earlier for that month and language, or `null`. Asks no AI."""
    summary = await summary_service.get_summary(session, user, filters.month, filters.language)
    return MonthlySummaryRead.model_validate(summary) if summary is not None else None


@router.post(
    "/monthly-summaries",
    response_model=MonthlySummaryRead,
    responses={**UNAUTHORIZED, **UNPROCESSABLE, **RATE_LIMITED, **SERVICE_UNAVAILABLE},
)
async def write_monthly_summary(
    data: MonthlySummaryCreate,
    user: CurrentUser,
    session: DbSession,
    clock: ClockDep,
    access: AiAccessDep,
) -> MonthlySummaryRead:
    """Writes the summary of a month, replacing an earlier one. Counts as one AI use."""
    summary = await summary_service.write_summary(
        session, user, clock, access, data.month, data.language
    )
    return MonthlySummaryRead.model_validate(summary)
