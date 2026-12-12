"""What the user's subscriptions cost: per subscription, per category and in total."""

import uuid
from collections import defaultdict
from dataclasses import dataclass

from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.recurring_cost import AverageCost, average_cost
from app.models import RecurringPayment, RecurringStatus, User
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


def _category_costs(items: list[SubscriptionCost]) -> list[CategoryCost]:
    sums: dict[uuid.UUID, int] = defaultdict(int)
    for item in items:
        sums[item.payment.category_id] += item.cost.monthly_minor
    costs = [CategoryCost(category_id, monthly) for category_id, monthly in sums.items()]
    return sorted(costs, key=lambda cost: (-cost.monthly_minor, cost.category_id))


def _totals(items: list[SubscriptionCost]) -> list[CurrencyCost]:
    """Per currency (no conversion). Sums the rounded costs, so the parts add up to the total."""
    by_currency: dict[str, list[SubscriptionCost]] = defaultdict(list)
    for item in items:
        if item.payment.status is RecurringStatus.ACTIVE:
            by_currency[item.payment.currency].append(item)
    return [
        CurrencyCost(
            currency=currency,
            monthly_minor=sum(item.cost.monthly_minor for item in group),
            yearly_minor=sum(item.cost.yearly_minor for item in group),
            subscription_count=len(group),
            categories=_category_costs(group),
        )
        for currency, group in sorted(by_currency.items())
    ]


async def summarize_subscriptions(session: AsyncSession, user: User) -> SubscriptionSummary:
    """Active subscriptions, then paused ones (which the totals leave out), each most expensive
    first within its currency. Ended ones cost nothing any more and are not listed."""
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
    return SubscriptionSummary(totals=_totals(items), subscriptions=items)
