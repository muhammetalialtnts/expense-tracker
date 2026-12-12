"""One question to the assistant: the model asks for tools, the server runs them (read-only,
for the signed-in user) and hands back the results, until the model answers."""

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.domain.dates import parse_timezone, today_in
from app.models import User
from app.modules.ai.access import AiAccess
from app.modules.ai.client import Message, ModelMessage, ToolResults, UserMessage
from app.modules.ai.errors import AiFailedError
from app.modules.assistant.prompts import CHAT_INSTRUCTIONS, LANGUAGE_NAMES
from app.modules.assistant.registry import ToolContext, ToolRegistry
from app.modules.assistant.schemas import (
    HISTORY_USED_MESSAGES,
    AssistantMessageCreate,
    ChatMessage,
    ChatRole,
)

#: Model calls for one question. Tool calls still pending after the last one are a failure.
MAX_ROUNDS = 5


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
) -> str:
    instructions = _instructions(user, clock, data)
    messages = [*_history_messages(data.history), UserMessage(text=data.question)]
    context = ToolContext(session=session, user=user, clock=clock)
    client = await access.begin()
    for _ in range(MAX_ROUNDS):
        reply = await client.generate(
            instructions=instructions, messages=messages, tools=registry.declarations()
        )
        if not reply.tool_calls:
            answer = reply.text.strip()
            if not answer:
                raise AiFailedError
            return answer
        messages.append(reply)
        messages.append(
            ToolResults(
                results=tuple([await registry.run(context, call) for call in reply.tool_calls])
            )
        )
    raise AiFailedError
