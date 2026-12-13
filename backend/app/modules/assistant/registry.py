"""The read-only tools the assistant's model may call, and how a call is checked and run.

Adding a tool: write a Pydantic model for its arguments and an async handler, wrap them with
`define_tool` and list the result in `tools.DEFAULT_TOOLS`. The model's arguments are outside
input: they are validated here, and a bad call gives the model an error to read, never a 500.
"""

import logging
from collections.abc import Awaitable, Callable, Iterable
from dataclasses import dataclass

from pydantic import BaseModel, ConfigDict, ValidationError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.clock import Clock
from app.core.errors import AppError
from app.models import User
from app.modules.ai.client import AiClient, JsonObject, Tool, ToolCall, ToolResult

logger = logging.getLogger(__name__)

MAX_ERROR_FIELDS = 5


class ToolArgumentError(Exception):
    """The model asked for something that makes no sense. The message goes back to the model, so
    it must say how to fix the call and must not contain anything private."""


@dataclass(frozen=True)
class ToolContext:
    """Everything a tool may use. The user comes from the session, never from the model."""

    session: AsyncSession
    user: User
    clock: Clock
    #: For the tool that searches by meaning; the other tools ask no AI.
    ai: AiClient | None = None
    session_factory: async_sessionmaker[AsyncSession] | None = None


class ToolArguments(BaseModel):
    """Base of every tool's arguments: unknown ones are an error the model can read."""

    model_config = ConfigDict(extra="forbid")


@dataclass(frozen=True)
class AssistantTool:
    name: str
    description: str
    parameters: JsonObject
    run: Callable[[ToolContext, JsonObject], Awaitable[JsonObject]]


def _drop_titles(schema: object) -> None:
    """Pydantic adds a `title` to everything; the model needs none of them."""
    if isinstance(schema, dict):
        schema.pop("title", None)
        for value in schema.values():
            _drop_titles(value)
    elif isinstance(schema, list):
        for item in schema:
            _drop_titles(item)


def define_tool[ArgsT: ToolArguments](
    *,
    name: str,
    description: str,
    arguments: type[ArgsT],
    handler: Callable[[ToolContext, ArgsT], Awaitable[JsonObject]],
) -> AssistantTool:
    parameters = arguments.model_json_schema()
    _drop_titles(parameters)

    async def run(context: ToolContext, raw_arguments: JsonObject) -> JsonObject:
        return await handler(context, arguments.model_validate(raw_arguments))

    return AssistantTool(name=name, description=description, parameters=parameters, run=run)


def _validation_message(error: ValidationError) -> str:
    # Field names and rules only: the invalid values are the model's own, but never echoed.
    problems = [
        f"{'.'.join(str(part) for part in item['loc']) or 'arguments'}: {item['msg']}"
        for item in error.errors(include_input=False, include_url=False)[:MAX_ERROR_FIELDS]
    ]
    return "Invalid arguments. " + "; ".join(problems)


class ToolRegistry:
    def __init__(self, tools: Iterable[AssistantTool]) -> None:
        self._tools = {tool.name: tool for tool in tools}

    def declarations(self) -> list[Tool]:
        return [
            Tool(name=tool.name, description=tool.description, parameters=tool.parameters)
            for tool in self._tools.values()
        ]

    async def run(self, context: ToolContext, call: ToolCall) -> ToolResult:
        """Runs one call. Whatever goes wrong becomes an `error` result for the model."""
        return ToolResult(call=call, result=await self._result(context, call))

    async def _result(self, context: ToolContext, call: ToolCall) -> JsonObject:
        tool = self._tools.get(call.name)
        if tool is None:
            return {"error": f"There is no tool named {call.name!r}. Use one that was offered."}
        try:
            return await tool.run(context, call.arguments)
        except ValidationError as error:
            return {"error": _validation_message(error)}
        except ToolArgumentError as error:
            return {"error": str(error)}
        except AppError as error:
            return {"error": error.message}
