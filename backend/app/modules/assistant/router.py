"""`/assistant`: ask questions about your own money. Nothing is stored on the server."""

from fastapi import APIRouter

from app.core.clock import ClockDep
from app.core.db import DbSession
from app.core.openapi import RATE_LIMITED, SERVICE_UNAVAILABLE, UNAUTHORIZED, UNPROCESSABLE
from app.modules.ai.dependencies import AiAccessDep
from app.modules.assistant import service
from app.modules.assistant.schemas import AssistantAnswer, AssistantMessageCreate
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
    user: CurrentUser,
    session: DbSession,
    clock: ClockDep,
    access: AiAccessDep,
) -> AssistantAnswer:
    """Answers a question about the user's money. The conversation is kept in the browser and sent
    along; the server stores none of it. Counts as one AI use."""
    answer = await service.answer_question(session, user, clock, access, default_registry(), data)
    return AssistantAnswer(answer=answer)
