"""Tools over the statistics: spending by category, two periods side by side, monthly totals."""

from datetime import date

from pydantic import Field

from app.domain.stats import Period
from app.models import CategoryKind
from app.modules.ai.client import JsonObject
from app.modules.assistant.formatting import money, month_label, period_facts, whole_percent
from app.modules.assistant.registry import (
    AssistantTool,
    ToolArgumentError,
    ToolArguments,
    ToolContext,
    define_tool,
)
from app.modules.assistant.scope import (
    CONVERT_FIELD,
    CURRENCY_FIELD,
    amounts_to_report,
    conversion_facts,
    make_period,
)
from app.modules.stats import repository as stats_repository
from app.modules.stats.repository import Amounts, CategoryTotalRow
from app.modules.stats.schemas import StatsInterval

MAX_CATEGORIES = 15
MAX_MONTHS = 24
DAYS_PER_MONTH_BOUND = 31


class SpendingArguments(ToolArguments):
    date_from: date = Field(description="First day, inclusive (YYYY-MM-DD).")
    date_to: date = Field(description="Last day, inclusive (YYYY-MM-DD).")
    kind: CategoryKind = Field(default=CategoryKind.EXPENSE, description="expense or income.")
    currency: str | None = CURRENCY_FIELD
    convert: bool = CONVERT_FIELD


def _category_rows(rows: list[CategoryTotalRow], currency: str) -> list[JsonObject]:
    total = sum(row.total_minor for row in rows)
    return [
        {
            "category": row.name,
            "total": money(row.total_minor, currency),
            "percent_of_total": whole_percent(row.total_minor, total),
        }
        for row in rows[:MAX_CATEGORIES]
    ]


async def spending_by_category(context: ToolContext, args: SpendingArguments) -> JsonObject:
    period = make_period(args.date_from, args.date_to)
    results: list[JsonObject] = []
    notes: dict[str, object] = {}
    for amounts in await amounts_to_report(context, args.currency, convert=args.convert):
        rows = await stats_repository.category_totals(
            context.session, context.user.id, amounts, period, args.kind
        )
        notes = await conversion_facts(context, amounts, period)
        if rows or amounts.convert:
            results.append(
                {
                    "currency": amounts.currency,
                    "total": money(sum(row.total_minor for row in rows), amounts.currency),
                    "categories": _category_rows(rows, amounts.currency),
                    "more_categories_not_shown": max(0, len(rows) - MAX_CATEGORIES),
                }
            )
    return {
        "period": period_facts(period),
        "kind": args.kind.value,
        "results": results,
        "has_data": any(result["categories"] for result in results),
        **notes,
    }


class CompareArguments(ToolArguments):
    first_from: date = Field(description="First period, first day (YYYY-MM-DD).")
    first_to: date = Field(description="First period, last day.")
    second_from: date = Field(description="Second period, first day.")
    second_to: date = Field(description="Second period, last day.")
    kind: CategoryKind = Field(default=CategoryKind.EXPENSE, description="expense or income.")
    currency: str | None = CURRENCY_FIELD
    convert: bool = CONVERT_FIELD


def category_changes(
    first: list[CategoryTotalRow],
    second: list[CategoryTotalRow],
    currency: str,
    *,
    limit: int = MAX_CATEGORIES,
) -> list[JsonObject]:
    """Per category, `second - first`, the largest changes first."""
    first_by_name = {row.name: row.total_minor for row in first}
    second_by_name = {row.name: row.total_minor for row in second}
    names = sorted(
        first_by_name.keys() | second_by_name.keys(),
        key=lambda name: (
            -abs(second_by_name.get(name, 0) - first_by_name.get(name, 0)),
            name.lower(),
        ),
    )
    return [
        {
            "category": name,
            "first_period": money(first_by_name.get(name, 0), currency),
            "second_period": money(second_by_name.get(name, 0), currency),
            "change": money(second_by_name.get(name, 0) - first_by_name.get(name, 0), currency),
        }
        for name in names[:limit]
    ]


async def compare_periods(context: ToolContext, args: CompareArguments) -> JsonObject:
    first = make_period(args.first_from, args.first_to)
    second = make_period(args.second_from, args.second_to)
    results: list[JsonObject] = []
    notes: dict[str, object] = {}
    for amounts in await amounts_to_report(context, args.currency, convert=args.convert):
        rows = [
            await stats_repository.category_totals(
                context.session, context.user.id, amounts, period, args.kind
            )
            for period in (first, second)
        ]
        totals = [sum(row.total_minor for row in period_rows) for period_rows in rows]
        notes = await conversion_facts(
            context,
            amounts,
            max(first, second, key=lambda period: period.end),
            start=min(first.start, second.start),
        )
        if any(totals) or amounts.convert:
            results.append(
                {
                    "currency": amounts.currency,
                    "first_period_total": money(totals[0], amounts.currency),
                    "second_period_total": money(totals[1], amounts.currency),
                    "change": money(totals[1] - totals[0], amounts.currency),
                    "categories": category_changes(rows[0], rows[1], amounts.currency),
                }
            )
    return {
        "first_period": period_facts(first),
        "second_period": period_facts(second),
        "kind": args.kind.value,
        "change_means": "second period minus first period",
        "results": results,
        "has_data": bool(results),
        **notes,
    }


class MonthlyTotalsArguments(ToolArguments):
    date_from: date = Field(description="First day (YYYY-MM-DD), best the first of a month.")
    date_to: date = Field(description="Last day, best the last of a month.")
    currency: str | None = CURRENCY_FIELD
    convert: bool = CONVERT_FIELD


def _check_months(period: Period) -> None:
    if period.days > MAX_MONTHS * DAYS_PER_MONTH_BOUND:
        raise ToolArgumentError(f"Ask for at most {MAX_MONTHS} months at a time")


async def monthly_totals(context: ToolContext, args: MonthlyTotalsArguments) -> JsonObject:
    period = make_period(args.date_from, args.date_to)
    _check_months(period)
    results: list[JsonObject] = []
    notes: dict[str, object] = {}
    for amounts in await amounts_to_report(context, args.currency, convert=args.convert):
        buckets = await stats_repository.timeseries(
            context.session, context.user.id, amounts, period, StatsInterval.MONTH
        )
        notes = await conversion_facts(context, amounts, period)
        if any(bucket.income_minor or bucket.expense_minor for bucket in buckets):
            results.append(_month_rows(amounts, buckets))
    return {"period": period_facts(period), "results": results, "has_data": bool(results), **notes}


def _month_rows(amounts: Amounts, buckets: list[stats_repository.BucketTotals]) -> JsonObject:
    currency = amounts.currency
    return {
        "currency": currency,
        "months": [
            {
                "month": month_label(bucket.period_start),
                "income": money(bucket.income_minor, currency),
                "expense": money(bucket.expense_minor, currency),
                "net": money(bucket.income_minor - bucket.expense_minor, currency),
            }
            for bucket in buckets
        ],
    }


STATS_TOOLS: list[AssistantTool] = [
    define_tool(
        name="spending_by_category",
        description="Totals per category (largest first) for a period, with each category's "
        "share of the total. Subcategories count toward their parent category.",
        arguments=SpendingArguments,
        handler=spending_by_category,
    ),
    define_tool(
        name="compare_periods",
        description="Two periods side by side: totals and per category, with the change "
        "(second minus first) already calculated. Use it for 'why more than last month'.",
        arguments=CompareArguments,
        handler=compare_periods,
    ),
    define_tool(
        name="monthly_totals",
        description="Income, expense and net for every month in a range (at most 24 months).",
        arguments=MonthlyTotalsArguments,
        handler=monthly_totals,
    ),
]
