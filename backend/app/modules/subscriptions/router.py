from http import HTTPStatus

from fastapi import APIRouter

from app.core.clock import ClockDep
from app.core.db import DbSession
from app.core.openapi import UNAUTHORIZED, UNPROCESSABLE
from app.modules.auth.dependencies import CurrentUser
from app.modules.exchange_rates.schemas import ConversionRead
from app.modules.recurring.schemas import RecurringPaymentRead
from app.modules.subscriptions import service
from app.modules.subscriptions.catalogue import CATALOGUE, CATALOGUE_CURRENCY, CATEGORY_TEMPLATES
from app.modules.subscriptions.schemas import (
    CatalogueRead,
    CurrencyCostRead,
    LocalizedNameRead,
    ServiceRead,
    SubscriptionCategoryRead,
    SubscriptionCostRead,
    SubscriptionCreate,
    SubscriptionSummaryRead,
)
from app.modules.subscriptions.summary import summarize_subscriptions

router = APIRouter(prefix="/subscriptions", tags=["subscriptions"])


@router.get("/catalogue", response_model=CatalogueRead, responses=UNAUTHORIZED)
async def get_catalogue(_user: CurrentUser) -> CatalogueRead:
    """Services, plans and prices kept in the repository, with the date they were checked."""
    return CatalogueRead(
        currency=CATALOGUE_CURRENCY,
        categories=[
            SubscriptionCategoryRead(
                key=key,
                name=LocalizedNameRead.model_validate(template.name),
                color=template.color,
                icon=template.icon,
            )
            for key, template in CATEGORY_TEMPLATES.items()
        ],
        services=[ServiceRead.model_validate(item) for item in CATALOGUE],
    )


@router.get("/summary", response_model=SubscriptionSummaryRead, responses=UNAUTHORIZED)
async def get_summary(
    user: CurrentUser, session: DbSession, clock: ClockDep, convert: bool = False
) -> SubscriptionSummaryRead:
    """Average cost per month and year. Paused subscriptions are listed but not in the totals.

    `convert` gives one total in the user's default currency, at the newest exchange rates."""
    summary = await summarize_subscriptions(session, user, clock, convert=convert)
    return SubscriptionSummaryRead(
        totals=[CurrencyCostRead.model_validate(total) for total in summary.totals],
        subscriptions=[
            SubscriptionCostRead(
                recurring_payment_id=item.payment.id,
                monthly_minor=item.cost.monthly_minor,
                yearly_minor=item.cost.yearly_minor,
            )
            for item in summary.subscriptions
        ],
        conversion=(
            ConversionRead.model_validate(summary.conversion) if summary.conversion else None
        ),
    )


@router.post(
    "",
    response_model=RecurringPaymentRead,
    status_code=HTTPStatus.CREATED,
    responses={**UNAUTHORIZED, **UNPROCESSABLE},
)
async def create_subscription(
    data: SubscriptionCreate, user: CurrentUser, session: DbSession, clock: ClockDep
) -> RecurringPaymentRead:
    """Add a recurring payment in the matching expense category, created if missing."""
    payment = await service.create_subscription(session, user, clock, data)
    return RecurringPaymentRead.model_validate(payment)
