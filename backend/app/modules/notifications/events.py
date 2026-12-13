"""The events that notify a user, worked out from their budgets, payments, transactions and
households.

They are looked up whenever notifications are read, so nothing else has to remember to send one.
The exception is a payment the recurring job posted: only the job knows it wasn't paid by hand, so
it stores that one itself (`payment_posted`).
"""

from datetime import date, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.domain.budget import BudgetLevel, budget_level
from app.domain.dates import month_start, parse_timezone, today_in
from app.domain.schedule import Frequency
from app.models import NotificationKind, RecurringPayment, RecurringStatus, User
from app.modules.budgets import service as budgets
from app.modules.notifications.household_events import find_household_events
from app.modules.notifications.repository import NewNotification, PriceChange
from app.modules.recurring import repository as recurring
from app.modules.subscriptions.catalogue import (
    CATALOGUE_CURRENCY,
    Plan,
    Service,
    find_plan,
    find_service,
)

RENEWAL_REMINDER_DAYS = 3

_BUDGET_KINDS = {
    BudgetLevel.ALMOST_USED: NotificationKind.BUDGET_ALMOST_USED,
    BudgetLevel.LIMIT_REACHED: NotificationKind.BUDGET_LIMIT_REACHED,
    BudgetLevel.EXCEEDED: NotificationKind.BUDGET_EXCEEDED,
}


async def _budget_events(session: AsyncSession, user: User, clock: Clock) -> list[NewNotification]:
    """This month's budgets, each at the highest level it has reached."""
    events = []
    for found, category_name in await budgets.list_current_budgets(session, user, clock):
        budget = found.budget
        available = budget.amount_minor + found.carried_over_minor
        level = budget_level(available_minor=available, spent_minor=found.spent_minor)
        if level is None:
            continue
        kind = _BUDGET_KINDS[level]
        events.append(
            NewNotification(
                # With the amount, so a budget whose limit is changed can notify again.
                event_key=f"{kind}:{budget.id}:{budget.amount_minor}",
                kind=kind,
                budget_id=budget.id,
                subject=category_name,
                amount_minor=found.spent_minor,
                limit_minor=available,
                currency=budget.currency,
                event_date=budget.month,
            )
        )
    return events


def _payment_event(
    kind: NotificationKind, payment: RecurringPayment, due_date: date
) -> NewNotification:
    return NewNotification(
        event_key=f"{kind}:{payment.id}:{due_date}",
        kind=kind,
        recurring_payment_id=payment.id,
        subject=payment.name,
        amount_minor=payment.amount_minor,
        currency=payment.currency,
        event_date=due_date,
    )


def payment_posted(payment: RecurringPayment, occurrence_date: date) -> NewNotification:
    return _payment_event(NotificationKind.PAYMENT_POSTED, payment, occurrence_date)


async def _due_payment_events(
    session: AsyncSession, user: User, today: date
) -> list[NewNotification]:
    """Unpaid payments due today, or earlier if the app was not opened on the day.

    Payments posted automatically are left out: they notify once they are posted."""
    payments = await recurring.list_active_payments_due_by(session, user.id, today)
    return [
        _payment_event(NotificationKind.PAYMENT_DUE, payment, payment.next_due_date)
        for payment in payments
        if not payment.auto_post and payment.next_due_date is not None
    ]


async def _renewal_events(session: AsyncSession, user: User, today: date) -> list[NewNotification]:
    """Subscriptions renewing in 1 to `RENEWAL_REMINDER_DAYS` days, the auto-posted ones too.

    On the due day itself `payment_due` or `payment_posted` takes over. A daily schedule that
    repeats within the window would remind for every occurrence, so it is left out."""
    subscriptions = await recurring.list_active_subscriptions_due_between(
        session,
        user.id,
        first_day=today + timedelta(days=1),
        last_day=today + timedelta(days=RENEWAL_REMINDER_DAYS),
    )
    return [
        _payment_event(NotificationKind.SUBSCRIPTION_RENEWAL, payment, payment.next_due_date)
        for payment in subscriptions
        if payment.next_due_date is not None
        and not (payment.frequency == Frequency.DAILY and payment.interval <= RENEWAL_REMINDER_DAYS)
    ]


async def _summary_events(session: AsyncSession, user: User, today: date) -> list[NewNotification]:
    """What subscriptions cost last month, per currency."""
    this_month = month_start(today)
    last_month = month_start(this_month - timedelta(days=1))
    totals = await recurring.sum_subscription_spending(
        session, user.id, start=last_month, end=this_month
    )
    kind = NotificationKind.SUBSCRIPTION_SUMMARY
    return [
        NewNotification(
            event_key=f"{kind}:{last_month}:{currency}",
            kind=kind,
            amount_minor=spent_minor,
            currency=currency,
            event_date=last_month,
        )
        for currency, spent_minor in totals
    ]


def _catalogue_plan(payment: RecurringPayment) -> tuple[Service, Plan] | None:
    """The plan the payment was set up from, if it is still in the catalogue."""
    if payment.catalogue_service_id is None or payment.catalogue_plan_id is None:
        return None
    service = find_service(payment.catalogue_service_id)
    plan = find_plan(service, payment.catalogue_plan_id) if service is not None else None
    return (service, plan) if service is not None and plan is not None else None


def _price_change(payment: RecurringPayment, tz: ZoneInfo) -> PriceChange | None:
    """A catalogue price that differs from what the subscription pays.

    Only prices that compare fairly count: confirmed, in the same currency, for the same schedule.
    A payment added on or after the day the prices were checked is left alone: the user saw
    that price and typed their own amount on purpose (family share, student price)."""
    found = _catalogue_plan(payment)
    if found is None:
        return None
    service, plan = found
    price = plan.amount_minor
    is_comparable = (
        payment.currency == CATALOGUE_CURRENCY
        and payment.frequency == plan.frequency
        and payment.interval == plan.interval
    )
    if price is None or not is_comparable or price == payment.amount_minor:
        return None
    if payment.created_at.astimezone(tz).date() >= service.prices_checked_on:
        return None
    kind = NotificationKind.PRICE_CHANGED
    return PriceChange(
        # With the price, so each new price notifies once and an unchanged one is not repeated.
        event_key=f"{kind}:{payment.id}:{price}",
        kind=kind,
        recurring_payment_id=payment.id,
        subject=payment.name,
        amount_minor=payment.amount_minor,
        limit_minor=price,
        currency=payment.currency,
        event_date=service.prices_checked_on,
    )


async def find_price_changes(session: AsyncSession, user: User) -> list[PriceChange]:
    """Active subscriptions whose price differs from the catalogue's (see `_price_change`)."""
    tz = parse_timezone(user.timezone)
    subscriptions = await recurring.list_current_subscriptions(session, user.id)
    changes = (
        _price_change(payment, tz)
        for payment in subscriptions
        if payment.status is RecurringStatus.ACTIVE
    )
    return [change for change in changes if change is not None]


async def find_events(session: AsyncSession, user: User, clock: Clock) -> list[NewNotification]:
    """Every event that applies now, including ones that have notified already."""
    today = today_in(parse_timezone(user.timezone), clock.now())
    return [
        *await _budget_events(session, user, clock),
        *await _due_payment_events(session, user, today),
        *await _renewal_events(session, user, today),
        *await _summary_events(session, user, today),
        *await find_price_changes(session, user),
        *await find_household_events(session, user, clock),
    ]
