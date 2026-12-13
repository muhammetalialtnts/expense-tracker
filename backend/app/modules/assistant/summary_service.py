"""Writes a month's summary with the model, and remembers it until it is written again."""

import json
from datetime import date

from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.domain.dates import month_start, parse_timezone, today_in
from app.domain.quoted_numbers import unknown_numbers
from app.models import MonthlySummary, User
from app.modules.ai.access import AiAccess
from app.modules.ai.client import AiClient, Message, UserMessage
from app.modules.ai.errors import AiFailedError
from app.modules.assistant import summary_repository
from app.modules.assistant.errors import NothingToSummarizeError, SummaryMonthInFutureError
from app.modules.assistant.prompts import (
    LANGUAGE_NAMES,
    SUMMARY_INSTRUCTIONS,
    WRONG_NUMBERS_REQUEST,
)
from app.modules.assistant.registry import ToolContext
from app.modules.assistant.schemas import AssistantLanguage
from app.modules.assistant.summary_facts import build_facts
from app.modules.assistant.summary_schemas import SummaryDraft

#: The first try, and one more when an amount was copied wrong.
MAX_ATTEMPTS = 2


async def get_summary(
    session: AsyncSession, user: User, month: date, language: AssistantLanguage
) -> MonthlySummary | None:
    return await summary_repository.get_summary(session, user.id, month, language.value)


async def write_summary(
    session: AsyncSession,
    user: User,
    clock: Clock,
    access: AiAccess,
    month: date,
    language: AssistantLanguage,
) -> MonthlySummary:
    if month > month_start(today_in(parse_timezone(user.timezone), clock.now())):
        raise SummaryMonthInFutureError
    found = await build_facts(ToolContext(session=session, user=user, clock=clock), month)
    if not found.has_data:
        raise NothingToSummarizeError
    client = await access.begin()
    text = await _write(client, json.dumps(found.facts, ensure_ascii=False), language)
    return await summary_repository.save_summary(
        session, user.id, month, language.value, text, written_at=clock.now()
    )


async def _write(client: AiClient, facts: str, language: AssistantLanguage) -> str:
    messages: list[Message] = [UserMessage(text=facts)]
    for _ in range(MAX_ATTEMPTS):
        reply = await client.generate(
            instructions=SUMMARY_INSTRUCTIONS.format(language=LANGUAGE_NAMES[language.value]),
            messages=messages,
            response_schema=SummaryDraft.model_json_schema(),
        )
        try:
            text = " ".join(SummaryDraft.model_validate_json(reply.text).sentences)
        except ValidationError as error:
            raise AiFailedError from error
        wrong = unknown_numbers(text, [facts])
        if not wrong:
            return text
        correction = WRONG_NUMBERS_REQUEST.format(numbers=", ".join(wrong))
        messages += [reply, UserMessage(text=correction)]
    raise AiFailedError
