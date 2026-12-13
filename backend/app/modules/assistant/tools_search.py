"""The tool that finds transactions by meaning, also in the text of receipts."""

from pydantic import Field

from app.modules.ai.client import JsonObject
from app.modules.assistant.registry import (
    AssistantTool,
    ToolArgumentError,
    ToolArguments,
    ToolContext,
    define_tool,
)
from app.modules.semantic_search.schemas import QUERY_MAX_LENGTH, QUERY_MIN_LENGTH
from app.modules.semantic_search.service import find_candidates

MAX_CANDIDATES = 12
MAX_TEXT_LENGTH = 600


class MeaningArguments(ToolArguments):
    query: str = Field(
        min_length=QUERY_MIN_LENGTH,
        max_length=QUERY_MAX_LENGTH,
        description="What to look for, in the user's words.",
    )


async def search_by_meaning(context: ToolContext, args: MeaningArguments) -> JsonObject:
    if context.ai is None or context.session_factory is None:
        raise ToolArgumentError("This search is not available here")
    found = await find_candidates(
        context.session, context.session_factory, context.ai, context.user, args.query
    )
    return {
        "possible_matches": [item.text[:MAX_TEXT_LENGTH] for item in found.items[:MAX_CANDIDATES]],
        "note": "Only possible matches: use the ones that really fit, and say so if none does.",
    }


SEARCH_TOOLS: list[AssistantTool] = [
    define_tool(
        name="search_by_meaning",
        description="Finds transactions about a thing or topic when the exact shop, note or "
        "category is not known; also looks in the text of receipts. Never add up its amounts.",
        arguments=MeaningArguments,
        handler=search_by_meaning,
    ),
]
