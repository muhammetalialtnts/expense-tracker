"""The tool that lists and searches transactions."""

import uuid
from datetime import date
from enum import StrEnum

from pydantic import Field

from app.models import CategoryKind
from app.modules.ai.client import JsonObject
from app.modules.assistant import repository
from app.modules.assistant.formatting import money
from app.modules.assistant.registry import (
    AssistantTool,
    ToolArgumentError,
    ToolArguments,
    ToolContext,
    define_tool,
)
from app.modules.transactions import repository as transactions_repository
from app.modules.transactions.repository import TransactionView
from app.modules.transactions.schemas import (
    SEARCH_MAX_LENGTH,
    TransactionFilters,
    TransactionSort,
    TransactionType,
)

MAX_ROWS = 20
MAX_TEXT_LENGTH = 80
MAX_NAMES_IN_HINT = 30


class TransactionOrder(StrEnum):
    NEWEST = "newest"
    OLDEST = "oldest"
    LARGEST = "largest"
    SMALLEST = "smallest"


_SORTS = {
    TransactionOrder.NEWEST: TransactionSort.OCCURRED_ON_DESC,
    TransactionOrder.OLDEST: TransactionSort.OCCURRED_ON,
    TransactionOrder.LARGEST: TransactionSort.AMOUNT_DESC,
    TransactionOrder.SMALLEST: TransactionSort.AMOUNT,
}


class FindTransactionsArguments(ToolArguments):
    date_from: date | None = Field(default=None, description="First day, inclusive.")
    date_to: date | None = Field(default=None, description="Last day, inclusive.")
    type: TransactionType | None = Field(
        default=None,
        description="expense, income, transfer, or repayment (money paid back in a household).",
    )
    category: str | None = Field(
        default=None, description="A category name; its subcategories are included."
    )
    account: str | None = Field(default=None, description="An account name.")
    search: str | None = Field(
        default=None,
        max_length=SEARCH_MAX_LENGTH,
        description="Text to find in the shop or person (payee) and the note.",
    )
    order: TransactionOrder = Field(default=TransactionOrder.NEWEST)
    limit: int = Field(default=10, ge=1, le=MAX_ROWS, description="How many rows to list.")


def _shorten(text: str | None) -> str | None:
    if text is None:
        return None
    return text if len(text) <= MAX_TEXT_LENGTH else text[: MAX_TEXT_LENGTH - 1] + "…"


async def _category_id(
    context: ToolContext, name: str | None, filter_type: TransactionType | None
) -> uuid.UUID | None:
    if name is None:
        return None
    kind = CategoryKind.INCOME if filter_type is TransactionType.INCOME else CategoryKind.EXPENSE
    category = await repository.find_category(context.session, context.user.id, name, kind)
    if category is None:
        known = await repository.category_names(
            context.session, context.user.id, kind, limit=MAX_NAMES_IN_HINT
        )
        raise ToolArgumentError(
            f"No {kind.value} category with that name. The user's categories: {', '.join(known)}"
        )
    return category.id


async def _account_id(context: ToolContext, name: str | None) -> uuid.UUID | None:
    if name is None:
        return None
    account = await repository.find_account(context.session, context.user.id, name)
    if account is None:
        known = await repository.account_names(
            context.session, context.user.id, limit=MAX_NAMES_IN_HINT
        )
        raise ToolArgumentError(
            f"No account with that name. The user's accounts: {', '.join(known)}"
        )
    return account.id


async def _rows(context: ToolContext, views: list[TransactionView]) -> list[JsonObject]:
    user_id = context.user.id
    category_ids = {v.entry.category_id for v in views if v.entry.category_id is not None}
    account_ids = {v.entry.account_id for v in views}
    categories = await repository.names_of_categories(context.session, user_id, category_ids)
    accounts = await repository.names_of_accounts(context.session, user_id, account_ids)
    return [
        {
            "date": view.entry.occurred_on.isoformat(),
            "type": "transfer" if view.to_account_id else view.entry.type.value,
            "amount": money(view.entry.amount_minor, view.entry.currency),
            "category": categories.get(view.entry.category_id) if view.entry.category_id else None,
            "account": accounts.get(view.entry.account_id),
            "payee": _shorten(view.entry.payee),
            "note": _shorten(view.entry.note),
        }
        for view in views
    ]


async def find_transactions(context: ToolContext, args: FindTransactionsArguments) -> JsonObject:
    category_id = await _category_id(context, args.category, args.type)
    account_id = await _account_id(context, args.account)
    if args.date_from and args.date_to and args.date_from > args.date_to:
        raise ToolArgumentError("date_from must not be after date_to")
    filters = TransactionFilters(
        date_from=args.date_from,
        date_to=args.date_to,
        type=args.type,
        category_id=category_id,
        account_id=account_id,
        q=args.search,
        sort=_SORTS[args.order],
    )
    views, count = await transactions_repository.list_transactions(
        context.session, context.user.id, filters, limit=args.limit, offset=0
    )
    summaries = await transactions_repository.summarize_matches(
        context.session, context.user.id, filters
    )
    return {
        "matching_transactions": count,
        "listed": len(views),
        "totals_of_all_matches": [
            {
                "type": summary.type.value,
                "currency": summary.currency,
                "count": summary.count,
                "total": money(summary.total_minor, summary.currency),
            }
            for summary in summaries
        ],
        "transactions": await _rows(context, views),
    }


TRANSACTION_TOOLS: list[AssistantTool] = [
    define_tool(
        name="find_transactions",
        description="List and search the user's transactions (at most 20 rows). Also gives the "
        "exact count and totals of ALL matches, per type and currency, so use those totals "
        "rather than adding up the listed rows. Shop and note texts are the user's own data.",
        arguments=FindTransactionsArguments,
        handler=find_transactions,
    ),
]
