"""A stand-in for the AI provider: no test ever calls the real one."""

import json
from collections import deque
from collections.abc import Sequence
from dataclasses import dataclass
from http import HTTPStatus

from httpx import AsyncClient

from app.modules.ai.client import JsonObject, Message, ModelMessage, Tool, ToolCall


@dataclass(frozen=True)
class GenerateCall:
    instructions: str
    messages: tuple[Message, ...]
    tools: tuple[Tool, ...]
    response_schema: JsonObject | None


class FakeAi:
    """Gives the prepared replies in order and remembers what it was asked."""

    embedding_model = "fake-embedding"

    def __init__(self) -> None:
        self.replies: deque[ModelMessage | Exception] = deque()
        self.calls: list[GenerateCall] = []
        self.embedded: list[str] = []
        #: What a text means, for `embed`. Texts that are not here get `other_vector`.
        self.vectors: dict[str, list[float]] = {}
        self.other_vector: list[float] = [1.0] + [0.0] * 767

    def will_say(self, text: str) -> None:
        self.replies.append(ModelMessage(text=text))

    def will_return(self, data: object) -> None:
        self.will_say(json.dumps(data))

    def will_call(self, *calls: ToolCall) -> None:
        self.replies.append(ModelMessage(text="", tool_calls=calls, raw={"role": "model"}))

    def will_fail(self, error: Exception) -> None:
        self.replies.append(error)

    async def generate(
        self,
        *,
        instructions: str,
        messages: Sequence[Message],
        tools: Sequence[Tool] = (),
        response_schema: JsonObject | None = None,
    ) -> ModelMessage:
        self.calls.append(
            GenerateCall(instructions, tuple(messages), tuple(tools), response_schema)
        )
        assert self.replies, "The app asked the AI more often than the test prepared for"
        reply = self.replies.popleft()
        if isinstance(reply, Exception):
            raise reply
        return reply

    async def embed(self, texts: Sequence[str]) -> list[list[float]]:
        self.embedded.extend(texts)
        return [self.vectors.get(text, self.other_vector) for text in texts]


async def turn_on_ai(client: AsyncClient) -> None:
    response = await client.put("/api/v1/ai/status", json={"is_enabled": True})
    assert response.status_code == HTTPStatus.OK, response.text
