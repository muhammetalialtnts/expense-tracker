"""One question to the assistant: the model asks for tools, the server runs them (read-only,
for the signed-in user) and hands back the results, until the model answers."""

import json

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.clock import Clock
from app.domain.dates import parse_timezone, today_in
from app.domain.quoted_numbers import unknown_numbers
from app.models import User
from app.modules.ai.access import AiAccess
from app.modules.ai.client import Message, ModelMessage, ToolResults, UserMessage
from app.modules.ai.errors import AiFailedError
from app.modules.assistant.prompts import (
    CHAT_INSTRUCTIONS,
    LANGUAGE_NAMES,
    WRONG_NUMBERS_REQUEST,
)
from app.modules.assistant.registry import ToolContext, ToolRegistry
from app.modules.assistant.schemas import (
    HISTORY_USED_MESSAGES,
    AssistantMessageCreate,
    ChatMessage,
    ChatRole,
)

#: Model calls for one question. Without a usable answer after the last one it has failed.
MAX_ROUNDS = 8


def _history_messages(history: list[ChatMessage]) -> list[Message]:
    """The newest messages, starting with a question: the provider wants the conversation to
    begin with the user. Everything here is the user's own input, so it is only ever text."""
    recent = history[-HISTORY_USED_MESSAGES:]
    while recent and recent[0].role is not ChatRole.USER:
        recent = recent[1:]
    return [
        UserMessage(text=item.text) if item.role is ChatRole.USER else ModelMessage(text=item.text)
        for item in recent
    ]


def _instructions(user: User, clock: Clock, data: AssistantMessageCreate) -> str:
    today = today_in(parse_timezone(user.timezone), clock.now())
    return CHAT_INSTRUCTIONS.format(
        today=today.isoformat(),
        currency=user.default_currency,
        language=LANGUAGE_NAMES[data.language.value],
    )


async def answer_question(
    session: AsyncSession,
    user: User,
    clock: Clock,
    access: AiAccess,
    registry: ToolRegistry,
    data: AssistantMessageCreate,
    session_factory: async_sessionmaker[AsyncSession],
) -> str:
    instructions = _instructions(user, clock, data)
    messages = [*_history_messages(data.history), UserMessage(text=data.question)]
    sources = [instructions, *(message.text for message in data.history), data.question]
    client = await access.begin()
    context = ToolContext(
        session=session, user=user, clock=clock, ai=client, session_factory=session_factory
    )
    for _ in range(MAX_ROUNDS):
        reply = await client.generate(
            instructions=instructions, messages=messages, tools=registry.declarations()
        )
        messages.append(reply)
        if reply.tool_calls:
            results = [await registry.run(context, call) for call in reply.tool_calls]
            sources.extend(json.dumps(result.result, ensure_ascii=False) for result in results)
            messages.append(ToolResults(results=tuple(results)))
            continue
        answer = reply.text.strip()
        if not answer:
            raise AiFailedError
        # Models sometimes get a digit wrong while copying. A wrong amount must never be shown.
        wrong = unknown_numbers(answer, sources)
        if not wrong:
            return answer
        messages.append(UserMessage(text=WRONG_NUMBERS_REQUEST.format(numbers=", ".join(wrong))))
    raise AiFailedError
