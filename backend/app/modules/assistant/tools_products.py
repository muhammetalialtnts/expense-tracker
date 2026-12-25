"""The tool over the online products whose price the user follows."""

from datetime import datetime
from zoneinfo import ZoneInfo

from app.domain.dates import parse_timezone
from app.models import TrackedProduct
from app.modules.ai.client import JsonObject
from app.modules.assistant.formatting import money
from app.modules.assistant.registry import AssistantTool, ToolArguments, ToolContext, define_tool
from app.modules.products import repository
from app.modules.products.shops import shop_name

#: After a failed attempt only the time of that attempt is stored, not the age of the price.
OLD_PRICE = "unknown: this is an old price, the app could not read the current one"


class ProductsArguments(ToolArguments):
    pass


def _local_time(moment: datetime, tz: ZoneInfo) -> str:
    return f"{moment.astimezone(tz):%Y-%m-%d %H:%M}"


def _product_facts(product: TrackedProduct, tz: ZoneInfo) -> JsonObject:
    currency = product.currency
    checked_at = _local_time(product.checked_at, tz)
    return {
        "name": product.name,
        "shop": shop_name(product.shop),
        "last_known_price": money(product.price_minor, currency),
        "price_read_at": checked_at if product.is_readable else OLD_PRICE,
        "last_attempt_failed_at": None if product.is_readable else checked_at,
        "in_stock_when_read": product.is_in_stock,
        "price_when_added": money(product.added_price_minor, currency),
        "added_on": f"{product.created_at.astimezone(tz):%Y-%m-%d}",
        "change_since_added": money(product.price_minor - product.added_price_minor, currency),
        "lowest_price_seen": money(product.lowest_price_minor, currency),
    }


async def product_prices(context: ToolContext, args: ProductsArguments) -> JsonObject:
    """The stored prices: a question never makes the app ask a shop."""
    tz = parse_timezone(context.user.timezone)
    products = await repository.list_products(context.session, context.user.id)
    return {
        "products": [_product_facts(product, tz) for product in products],
        "has_data": bool(products),
        "note": "These are all the products the user follows. The price of anything else is "
        "unknown; they can add a link on the product prices page.",
    }


PRODUCT_TOOLS: list[AssistantTool] = [
    define_tool(
        name="product_prices",
        description="The online shop products whose price the user follows: the last known price, "
        "when it was read, the price when it was added, the change since then and the lowest "
        "seen. Use it for what a product costs now or whether it got cheaper. It is about shop "
        "prices, not about what the user has bought.",
        arguments=ProductsArguments,
        handler=product_prices,
    ),
]
