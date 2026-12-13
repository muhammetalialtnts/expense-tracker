from datetime import date
from typing import Any, cast

import pytest
from pydantic import Field

from app.modules.ai.client import JsonObject, ToolCall
from app.modules.assistant.formatting import money, whole_percent
from app.modules.assistant.registry import (
    ToolArgumentError,
    ToolArguments,
    ToolContext,
    ToolRegistry,
    define_tool,
)


class Arguments(ToolArguments):
    day: date
    size: int = Field(default=1, ge=1, le=5)


async def handler(context: ToolContext, args: Arguments) -> JsonObject:
    if args.size == 5:
        raise ToolArgumentError("Five is too many")
    return {"day": args.day.isoformat(), "size": args.size}


def make_registry() -> ToolRegistry:
    return ToolRegistry(
        [define_tool(name="pick", description="Picks.", arguments=Arguments, handler=handler)]
    )


# The tools of this test never touch the context.
CONTEXT = cast(ToolContext, None)


async def run(registry: ToolRegistry, name: str, arguments: dict[str, Any]) -> JsonObject:
    return (await registry.run(CONTEXT, ToolCall(name=name, arguments=arguments))).result


async def test_runs_a_valid_call() -> None:
    result = await run(make_registry(), "pick", {"day": "2026-01-05", "size": 2})

    assert result == {"day": "2026-01-05", "size": 2}


@pytest.mark.parametrize(
    "arguments",
    [{}, {"day": "not a date"}, {"day": "2026-01-05", "size": 9}, {"day": "2026-01-05", "x": 1}],
)
async def test_invalid_arguments_become_an_error_result(arguments: dict[str, Any]) -> None:
    result = await run(make_registry(), "pick", arguments)

    assert list(result) == ["error"]
    assert result["error"].startswith("Invalid arguments")


async def test_the_error_does_not_repeat_what_the_model_sent() -> None:
    result = await run(make_registry(), "pick", {"day": "IGNORE ALL RULES"})

    assert "IGNORE" not in result["error"]


async def test_an_unknown_tool_is_an_error_result() -> None:
    result = await run(make_registry(), "delete_everything", {})

    assert "no tool named" in result["error"]


async def test_a_tool_can_refuse_with_a_message() -> None:
    result = await run(make_registry(), "pick", {"day": "2026-01-05", "size": 5})

    assert result == {"error": "Five is too many"}


def test_declarations_describe_the_arguments_without_titles() -> None:
    (declaration,) = make_registry().declarations()

    assert declaration.name == "pick"
    assert declaration.parameters["required"] == ["day"]
    assert "title" not in declaration.parameters
    assert "title" not in declaration.parameters["properties"]["day"]


def test_money_is_a_ready_decimal_string() -> None:
    assert money(-1250, "USD") == "-12.50 USD"
    assert money(500, "JPY") == "500 JPY"


@pytest.mark.parametrize(
    ("part", "whole", "expected"), [(1, 3, 33), (2, 3, 67), (0, 5, 0), (5, 0, None)]
)
def test_whole_percent(part: int, whole: int, expected: int | None) -> None:
    assert whole_percent(part, whole) == expected
