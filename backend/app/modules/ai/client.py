"""What the app needs from an AI model, whoever provides it.

Features depend on `AiClient`, so tests use a fake and the provider can change in one place.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any, Protocol

#: JSON in the provider's own shape. `Any`: it is passed on as is, never inspected by features.
type JsonObject = dict[str, Any]


@dataclass(frozen=True)
class InlineFile:
    """A file sent along with a message, such as a photo of a receipt."""

    media_type: str
    content: bytes


@dataclass(frozen=True)
class UserMessage:
    text: str
    files: tuple[InlineFile, ...] = ()


@dataclass(frozen=True)
class ToolCall:
    """The model asks the app to run one of the tools it was offered.

    `arguments` come from the model: validate them like any other outside input."""

    name: str
    arguments: JsonObject
    id: str | None = None


@dataclass(frozen=True)
class ToolResult:
    call: ToolCall
    result: JsonObject


@dataclass(frozen=True)
class ToolResults:
    """The answers to every tool call of one `ModelMessage`, in the same order."""

    results: tuple[ToolResult, ...]


@dataclass(frozen=True)
class ModelMessage:
    """What the model said: text, or tool calls the app has to answer.

    `raw` goes back unchanged in the next request. The provider keeps its reasoning in it and
    refuses a conversation where it is missing."""

    text: str
    tool_calls: tuple[ToolCall, ...] = ()
    raw: JsonObject | None = None


type Message = UserMessage | ModelMessage | ToolResults


@dataclass(frozen=True)
class Tool:
    name: str
    description: str
    #: JSON schema of the arguments.
    parameters: JsonObject


class AiClient(Protocol):
    @property
    def embedding_model(self) -> str:
        """Which model `embed` uses. Vectors of different models can't be compared."""
        ...

    async def generate(
        self,
        *,
        instructions: str,
        messages: Sequence[Message],
        tools: Sequence[Tool] = (),
        response_schema: JsonObject | None = None,
    ) -> ModelMessage:
        """The model's next message. With `response_schema` its text is JSON of that shape.

        Raises `AiFailedError` or `AiBusyError`."""
        ...

    async def embed(self, texts: Sequence[str]) -> list[list[float]]:
        """One vector of length 1 per text, for comparing meanings (dot product = similarity)."""
        ...
