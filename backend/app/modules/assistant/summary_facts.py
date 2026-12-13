"""The facts about one month that the summary is written from. The server finds and calculates
all of them; the model only puts them into words.

A month still running is compared with the same number of days of the month before, so the
comparison is fair."""

from dataclasses import dataclass
from datetime import date, timedelta

from app.core.clock import Clock
from app.domain.budget import budget_progress
from app.domain.dates import month_end, month_start, parse_timezone, today_in
from app.domain.stats import Period, percent_change
from app.models import CategoryKind, User
from app.modules.ai.client import JsonObject
from app.modules.assistant import repository
from app.modules.assistant.formatting import money, month_label, period_facts
from app.modules.assistant.registry import ToolContext
from app.modules.assistant.tools_stats import category_changes
from app.modules.budgets import repository as budgets_repository
from app.modules.notifications.events import find_price_changes
from app.modules.recurring import repository as recurring_repository
from app.modules.stats import repository as stats_repository
from app.modules.stats.repository import Amounts, Totals

MAX_CATEGORY_CHANGES = 3
MAX_LARGE_EXPENSES = 3
MAX_TEXT_LENGTH = 60


@dataclass(frozen=True)
class SummaryPeriods:
    month: date
    current: Period
    previous: Period
    is_in_progress: bool


@dataclass(frozen=True)
class SummaryFacts:
    facts: JsonObject
    #: Whether the month has any income or expense. Without, nothing is sent to the model.
    has_data: bool


def summary_periods(month: date, today: date) -> SummaryPeriods:
    is_in_progress = month_start(today) == month
    previous_start = month_start(month - timedelta(days=1))
    previous_end = month_end(previous_start)
    if is_in_progress:
        current = Period(start=month, end=today)
        previous_end = min(previous_end, previous_start + timedelta(days=current.days - 1))
    else:
        current = Period(start=month, end=month_end(month))
    return SummaryPeriods(month, current, Period(previous_start, previous_end), is_in_progress)


def _shorten(text: str | None) -> str | None:
    if text is None:
        return None
    return text if len(text) <= MAX_TEXT_LENGTH else text[: MAX_TEXT_LENGTH - 1] + "…"


def _is_empty(totals: Totals) -> bool:
    return totals.income_minor == 0 and totals.expense_minor == 0


async def _currency_facts(
    context: ToolContext, periods: SummaryPeriods, currency: str
) -> JsonObject | None:
    session, user_id = context.session, context.user.id
    amounts = Amounts(currency=currency)
    now, before = await stats_repository.period_totals(
        session, user_id, amounts, periods.current, periods.previous
    )
    if _is_empty(now):
        return None
    expense_rows = [
        await stats_repository.category_totals(
            session, user_id, amounts, period, CategoryKind.EXPENSE
        )
        for period in (periods.previous, periods.current)
    ]
    large = await repository.largest_expenses(
        session, user_id, periods.current, currency=currency, limit=MAX_LARGE_EXPENSES
    )
    return {
        "currency": currency,
        "income": money(now.income_minor, currency),
        "expense": money(now.expense_minor, currency),
        "net": money(now.income_minor - now.expense_minor, currency),
        "previous_income": money(before.income_minor, currency),
        "previous_expense": money(before.expense_minor, currency),
        "expense_change": money(now.expense_minor - before.expense_minor, currency),
        "expense_change_percent": percent_change(now.expense_minor, before.expense_minor),
        "biggest_expense_category_changes": [
            {
                "category": change["category"],
                "previous": change["first_period"],
                "this_month": change["second_period"],
                "change": change["change"],
            }
            for change in category_changes(
                expense_rows[0], expense_rows[1], currency, limit=MAX_CATEGORY_CHANGES
            )
        ],
        "biggest_expenses": [
            {
                "date": expense.day.isoformat(),
                "amount": money(expense.amount_minor, expense.currency),
                "payee": _shorten(expense.payee),
                "category": expense.category,
            }
            for expense in large
        ],
    }


async def _over_budget(context: ToolContext, month: date) -> list[JsonObject]:
    found = await budgets_repository.list_month_budgets(context.session, context.user.id, month)
    over: list[JsonObject] = []
    for usage, category in sorted(found, key=lambda item: item[1].lower()):
        progress = budget_progress(
            amount_minor=usage.budget.amount_minor,
            carried_over_minor=usage.carried_over_minor,
            spent_minor=usage.spent_minor,
        )
        if progress.remaining_minor < 0:
            currency = usage.budget.currency
            over.append(
                {
                    "category": category,
                    "budget": money(progress.available_minor, currency),
                    "spent": money(usage.spent_minor, currency),
                    "over_by": money(-progress.remaining_minor, currency),
                }
            )
    return over


async def _subscription_facts(context: ToolContext, periods: SummaryPeriods) -> JsonObject:
    session, user = context.session, context.user
    month = periods.month
    paid_now = await recurring_repository.sum_subscription_spending(
        session, user.id, start=periods.current.start, end=periods.current.end + timedelta(days=1)
    )
    paid_before = dict(
        await recurring_repository.sum_subscription_spending(
            session,
            user.id,
            start=periods.previous.start,
            end=periods.previous.end + timedelta(days=1),
        )
    )
    started = await repository.subscriptions_started(
        session, user.id, Period(month, month_end(month))
    )
    # Prices are compared with today's catalogue, so only the month that is still running
    # can say anything about them.
    changes = await find_price_changes(session, user) if periods.is_in_progress else []
    return {
        "payments_by_currency": [
            {
                "currency": currency,
                "this_month": money(total, currency),
                "previous": money(paid_before.get(currency, 0), currency),
            }
            for currency, total in sorted(paid_now)
        ],
        "new_subscriptions": [
            {"name": _shorten(payment.name), "price": money(payment.amount_minor, payment.currency)}
            for payment in started
        ],
        "price_changes": [
            {
                "name": _shorten(change.subject),
                "user_pays": money(change.amount_minor, change.currency),
                "current_catalogue_price": money(change.limit_minor or 0, change.currency),
            }
            for change in changes
        ],
    }


async def build_facts(context: ToolContext, month: date) -> SummaryFacts:
    user: User = context.user
    clock: Clock = context.clock
    today = today_in(parse_timezone(user.timezone), clock.now())
    periods = summary_periods(month, today)
    currencies = await stats_repository.account_currencies(context.session, user.id)
    per_currency = [
        found
        for currency in currencies
        if (found := await _currency_facts(context, periods, currency)) is not None
    ]
    facts: JsonObject = {
        "month": month_label(month),
        "is_month_still_running": periods.is_in_progress,
        "period": period_facts(periods.current),
        "compared_with": period_facts(periods.previous),
        "currencies": per_currency,
        "budgets_over_limit": await _over_budget(context, month),
        "subscriptions": await _subscription_facts(context, periods),
    }
    return SummaryFacts(facts=facts, has_data=bool(per_currency))
