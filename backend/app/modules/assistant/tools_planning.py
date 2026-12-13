"""Tools over what the user planned and owns: budgets, subscriptions, accounts, goals."""

from datetime import date

from pydantic import Field

from app.domain.budget import budget_progress
from app.domain.dates import month_start
from app.models import RecurringStatus
from app.modules.accounts import repository as accounts_repository
from app.modules.ai.client import JsonObject
from app.modules.assistant.formatting import money, month_label, whole_percent
from app.modules.assistant.registry import AssistantTool, ToolArguments, ToolContext, define_tool
from app.modules.budgets import repository as budgets_repository
from app.modules.budgets import service as budgets_service
from app.modules.goals import repository as goals_repository
from app.modules.notifications.events import find_price_changes
from app.modules.subscriptions.summary import summarize_subscriptions

MAX_ITEMS = 100


class BudgetsArguments(ToolArguments):
    month: date | None = Field(
        default=None, description="Any day of the month; leave out for the current month."
    )


async def budgets_of_month(context: ToolContext, args: BudgetsArguments) -> JsonObject:
    month = month_start(args.month) if args.month else None
    month = month or budgets_service.current_month(context.user, context.clock)
    # Read straight from the repository: the service also creates this month's repeating budgets.
    found = await budgets_repository.list_month_budgets(context.session, context.user.id, month)
    budgets: list[JsonObject] = []
    for usage, category in sorted(found, key=lambda item: item[1].lower()):
        currency = usage.budget.currency
        progress = budget_progress(
            amount_minor=usage.budget.amount_minor,
            carried_over_minor=usage.carried_over_minor,
            spent_minor=usage.spent_minor,
        )
        budgets.append(
            {
                "category": category,
                "budget": money(usage.budget.amount_minor, currency),
                "carried_over_from_last_month": money(usage.carried_over_minor, currency),
                "spent": money(usage.spent_minor, currency),
                "remaining": money(progress.remaining_minor, currency),
                "percent_spent": progress.percent_used,
                "is_over_budget": progress.remaining_minor < 0,
            }
        )
    return {"month": month_label(month), "budgets": budgets, "has_data": bool(budgets)}


class NoArguments(ToolArguments):
    pass


async def active_subscriptions(context: ToolContext, args: NoArguments) -> JsonObject:
    summary = await summarize_subscriptions(
        context.session, context.user, context.clock, convert=False
    )
    changes = await find_price_changes(context.session, context.user)
    subscriptions: list[JsonObject] = [
        {
            "name": item.payment.name,
            "status": item.payment.status.value,
            "price": money(item.payment.amount_minor, item.payment.currency),
            "repeats": f"every {item.payment.interval} {item.payment.frequency.value}",
            "average_monthly_cost": money(item.cost.monthly_minor, item.payment.currency),
            "next_payment": item.payment.next_due_date.isoformat()
            if item.payment.next_due_date
            else None,
        }
        for item in summary.subscriptions
    ]
    return {
        "subscriptions": subscriptions,
        "monthly_totals_of_active_ones": [
            {
                "currency": total.currency,
                "monthly": money(total.monthly_minor, total.currency),
                "yearly": money(total.yearly_minor, total.currency),
                "count": total.subscription_count,
            }
            for total in summary.totals
        ],
        "price_changes": [
            {
                "name": change.subject,
                "user_pays": money(change.amount_minor, change.currency),
                "current_catalogue_price": money(change.limit_minor or 0, change.currency),
                "prices_checked_on": change.event_date.isoformat(),
            }
            for change in changes
        ],
        "has_data": bool(subscriptions),
        "paused_are_not_in_totals": any(
            item.payment.status is RecurringStatus.PAUSED for item in summary.subscriptions
        ),
    }


async def account_balances(context: ToolContext, args: NoArguments) -> JsonObject:
    found, _ = await accounts_repository.list_accounts(
        context.session, context.user.id, include_archived=False, limit=MAX_ITEMS, offset=0
    )
    totals: dict[str, int] = {}
    for item in found:
        currency = item.account.currency
        totals[currency] = totals.get(currency, 0) + item.current_balance_minor
    return {
        "accounts": [
            {
                "name": item.account.name,
                "type": item.account.type.value,
                "balance": money(item.current_balance_minor, item.account.currency),
            }
            for item in found
        ],
        "total_per_currency": [
            money(total, currency) for currency, total in sorted(totals.items())
        ],
        "has_data": bool(found),
    }


async def savings_goals(context: ToolContext, args: NoArguments) -> JsonObject:
    found, _ = await goals_repository.list_goals(
        context.session, context.user.id, limit=MAX_ITEMS, offset=0
    )
    return {
        "goals": [
            {
                "name": item.goal.name,
                "target": money(item.goal.target_amount_minor, item.goal.currency),
                "saved": money(item.saved_minor, item.goal.currency),
                "still_missing": money(
                    max(0, item.goal.target_amount_minor - item.saved_minor), item.goal.currency
                ),
                "percent_saved": whole_percent(item.saved_minor, item.goal.target_amount_minor),
                "target_date": item.goal.target_date.isoformat() if item.goal.target_date else None,
            }
            for item in found
        ],
        "has_data": bool(found),
    }


PLANNING_TOOLS: list[AssistantTool] = [
    define_tool(
        name="budgets_of_month",
        description="The user's budgets for one month: per category the budget, what was spent, "
        "what remains and whether it is over.",
        arguments=BudgetsArguments,
        handler=budgets_of_month,
    ),
    define_tool(
        name="subscriptions",
        description="The user's subscriptions with price, average monthly cost, next payment, "
        "monthly totals per currency, and subscriptions whose price differs from the "
        "current catalogue price.",
        arguments=NoArguments,
        handler=active_subscriptions,
    ),
    define_tool(
        name="account_balances",
        description="The current balance of each of the user's accounts (archived ones left out), "
        "and the total per currency.",
        arguments=NoArguments,
        handler=account_balances,
    ),
    define_tool(
        name="savings_goals",
        description="The user's savings goals: target, saved so far, still missing, target date.",
        arguments=NoArguments,
        handler=savings_goals,
    ),
]
