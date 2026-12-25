"""Every tool the assistant offers. Another feature adds its own tool to this list."""

from app.modules.assistant.registry import AssistantTool, ToolRegistry
from app.modules.assistant.tools_planning import PLANNING_TOOLS
from app.modules.assistant.tools_products import PRODUCT_TOOLS
from app.modules.assistant.tools_search import SEARCH_TOOLS
from app.modules.assistant.tools_stats import STATS_TOOLS
from app.modules.assistant.tools_transactions import TRANSACTION_TOOLS

DEFAULT_TOOLS: list[AssistantTool] = [
    *STATS_TOOLS,
    *TRANSACTION_TOOLS,
    *PLANNING_TOOLS,
    *PRODUCT_TOOLS,
    *SEARCH_TOOLS,
]


def default_registry() -> ToolRegistry:
    return ToolRegistry(DEFAULT_TOOLS)
