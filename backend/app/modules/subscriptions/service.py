"""Subscriptions: recurring payments for a service from the catalogue, or one of the user's own."""

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.domain.localization import Language
from app.models import Category, CategoryKind, RecurringPayment, RecurringType, User
from app.modules.categories import repository as categories
from app.modules.categories import service as categories_service
from app.modules.categories.schemas import CategoryCreate
from app.modules.recurring import service as recurring
from app.modules.recurring.schemas import RecurringPaymentCreate
from app.modules.subscriptions.catalogue import (
    CATEGORY_TEMPLATES,
    Service,
    SubscriptionCategory,
    find_plan,
    find_service,
)
from app.modules.subscriptions.errors import InvalidSubscriptionError
from app.modules.subscriptions.schemas import SubscriptionCreate


def _catalogue_service(service_id: str, plan_id: str | None) -> Service:
    service = find_service(service_id)
    if service is None:
        raise InvalidSubscriptionError("The service is not in the catalogue")
    if plan_id is None or find_plan(service, plan_id) is None:
        raise InvalidSubscriptionError(f"{service.name} has no such plan")
    return service


async def _find_or_create_category(
    session: AsyncSession, user: User, key: SubscriptionCategory, language: Language
) -> Category:
    """The user's category by its name in any language, so switching languages adds no duplicate."""
    template = CATEGORY_TEMPLATES[key]
    found = await categories.find_top_level_by_name(
        session, user.id, CategoryKind.EXPENSE, template.name.all()
    )
    if found is not None:
        return found
    return await categories_service.create_category(
        session,
        user,
        CategoryCreate(
            name=template.name.in_language(language),
            kind=CategoryKind.EXPENSE,
            color=template.color,
            icon=template.icon,
        ),
    )


async def create_subscription(
    session: AsyncSession, user: User, clock: Clock, data: SubscriptionCreate
) -> RecurringPayment:
    service = (
        _catalogue_service(data.service_id, data.plan_id) if data.service_id is not None else None
    )
    category_key = service.category if service is not None else data.category
    assert category_key is not None  # the request needs a service or a category
    category = await _find_or_create_category(session, user, category_key, data.language)
    return await recurring.create_payment(
        session,
        user,
        clock,
        RecurringPaymentCreate(
            name=data.name,
            type=RecurringType.EXPENSE,
            account_id=data.account_id,
            category_id=category.id,
            amount_minor=data.amount_minor,
            # Shown on its transactions.
            payee=service.name if service is not None else data.name,
            frequency=data.frequency,
            interval=data.interval,
            start_date=data.start_date,
            auto_post=data.auto_post,
        ),
        subscription=recurring.SubscriptionLink(data.service_id, data.plan_id),
    )
