from http import HTTPStatus

from fastapi import APIRouter

from app.core.clock import ClockDep
from app.core.db import DbSession
from app.core.openapi import UNAUTHORIZED, UNPROCESSABLE
from app.modules.auth.dependencies import CurrentUser
from app.modules.recurring.schemas import RecurringPaymentRead
from app.modules.subscriptions import service
from app.modules.subscriptions.catalogue import CATALOGUE, CATALOGUE_CURRENCY, CATEGORY_TEMPLATES
from app.modules.subscriptions.schemas import (
    CatalogueRead,
    LocalizedNameRead,
    ServiceRead,
    SubscriptionCategoryRead,
    SubscriptionCreate,
)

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
