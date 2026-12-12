"""What the user's subscriptions cost: per subscription, per category and in total."""

import uuid
from collections import defaultdict
from dataclasses import dataclass
from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.domain.dates import parse_timezone, today_in
from app.domain.exchange import convert_minor
from app.domain.recurring_cost import AverageCost, average_cost
from app.models import RecurringPayment, RecurringStatus, User
from app.modules.exchange_rates import repository as exchange_rates
from app.modules.exchange_rates.service import Conversion
from app.modules.recurring import repository as recurring


@dataclass(frozen=True)
class SubscriptionCost:
    payment: RecurringPayment
    cost: AverageCost


@dataclass(frozen=True)
class CategoryCost:
    category_id: uuid.UUID
    monthly_minor: int


@dataclass(frozen=True)
class CurrencyCost:
    currency: str
    monthly_minor: int
    yearly_minor: int
    subscription_count: int
    categories: list[CategoryCost]


@dataclass(frozen=True)
class SubscriptionSummary:
    totals: list[CurrencyCost]
    subscriptions: list[SubscriptionCost]
    conversion: Conversion | None


def _category_costs(items: list[SubscriptionCost]) -> list[CategoryCost]:
    sums: dict[uuid.UUID, int] = defaultdict(int)
    for item in items:
        sums[item.payment.category_id] += item.cost.monthly_minor
    costs = [CategoryCost(category_id, monthly) for category_id, monthly in sums.items()]
    return sorted(costs, key=lambda cost: (-cost.monthly_minor, cost.category_id))


def _currency_cost(currency: str, items: list[SubscriptionCost]) -> CurrencyCost:
    """Sums the rounded costs, so the parts add up to the total."""
    return CurrencyCost(
        currency=currency,
        monthly_minor=sum(item.cost.monthly_minor for item in items),
        yearly_minor=sum(item.cost.yearly_minor for item in items),
        subscription_count=len(items),
        categories=_category_costs(items),
    )


def _totals(active: list[SubscriptionCost]) -> list[CurrencyCost]:
    """Per currency, without conversion."""
    by_currency: dict[str, list[SubscriptionCost]] = defaultdict(list)
    for item in active:
        by_currency[item.payment.currency].append(item)
    return [_currency_cost(currency, group) for currency, group in sorted(by_currency.items())]


def _convert(item: SubscriptionCost, target: str, rates: dict[str, Decimal]) -> SubscriptionCost:
    source = item.payment.currency
    if source == target:
        return item

    def convert(amount_minor: int) -> int:
        return convert_minor(
            amount_minor, source, target, source_rate=rates[source], target_rate=rates[target]
        )

    cost = AverageCost(
        monthly_minor=convert(item.cost.monthly_minor), yearly_minor=convert(item.cost.yearly_minor)
    )
    return SubscriptionCost(item.payment, cost)


async def _converted_totals(
    session: AsyncSession, user: User, clock: Clock, active: list[SubscriptionCost]
) -> tuple[list[CurrencyCost], Conversion]:
    """One total in the user's default currency, at the newest rates."""
    target = user.default_currency
    today = today_in(parse_timezone(user.timezone), clock.now())
    currencies = {item.payment.currency for item in active}
    rates = await exchange_rates.rates_on(session, currencies | {target}, today)
    usable = {target} | (rates.keys() if target in rates else set())
    included = [_convert(item, target, rates) for item in active if item.payment.currency in usable]
    conversion = Conversion(
        rate_date=await exchange_rates.latest_rate_date(session, today),
        missing_currencies=sorted(currencies - usable),
    )
    return [_currency_cost(target, included)] if included else [], conversion


async def summarize_subscriptions(
    session: AsyncSession, user: User, clock: Clock, *, convert: bool
) -> SubscriptionSummary:
    """Active subscriptions, then paused ones (which the totals leave out), each most expensive
    first within its currency. Ended ones cost nothing any more and are not listed.

    `convert` gives one total in the user's default currency instead of one per currency."""
    payments = await recurring.list_current_subscriptions(session, user.id)
    items = [
        SubscriptionCost(
            payment, average_cost(payment.amount_minor, payment.frequency, payment.interval)
        )
        for payment in payments
    ]
    items.sort(
        key=lambda item: (
            item.payment.status is not RecurringStatus.ACTIVE,
            item.payment.currency,
            -item.cost.monthly_minor,
            item.payment.name,
            item.payment.id,
        )
    )
    active = [item for item in items if item.payment.status is RecurringStatus.ACTIVE]
    if not convert:
        return SubscriptionSummary(_totals(active), items, conversion=None)
    totals, conversion = await _converted_totals(session, user, clock, active)
    return SubscriptionSummary(totals, items, conversion)
