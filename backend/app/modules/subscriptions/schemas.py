import uuid
from datetime import date
from typing import Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.core.fields import PositiveAmountMinor
from app.domain.localization import Language
from app.domain.schedule import Frequency
from app.modules.exchange_rates.schemas import ConversionRead
from app.modules.recurring.schemas import Interval, RecurringName
from app.modules.subscriptions.catalogue import SubscriptionCategory


class LocalizedNameRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    en: str
    tr: str


class SubscriptionCategoryRead(BaseModel):
    """The expense category subscriptions of this kind go to."""

    key: SubscriptionCategory
    name: LocalizedNameRead
    color: str
    icon: str


class PlanRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: LocalizedNameRead
    amount_minor: int | None = Field(
        description="In the catalogue's currency; `null` when the price could not be confirmed."
    )
    frequency: Frequency
    interval: int


class ServiceRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    category: SubscriptionCategory
    color: str
    prices_checked_on: date
    plans: list[PlanRead]


class CatalogueRead(BaseModel):
    currency: str
    categories: list[SubscriptionCategoryRead]
    services: list[ServiceRead]


class SubscriptionCreate(BaseModel):
    """A catalogue plan (`service_id` and `plan_id`), or a service of the user's own (`category`).

    The amount and schedule are always the user's: catalogue prices are only a suggestion."""

    model_config = ConfigDict(extra="forbid")

    name: RecurringName
    service_id: str | None = None
    plan_id: str | None = None
    category: SubscriptionCategory | None = None
    language: Language = Field(
        default=Language.EN, description="Names the category if it has to be created."
    )
    account_id: uuid.UUID
    amount_minor: PositiveAmountMinor
    frequency: Frequency = Frequency.MONTHLY
    interval: Interval = 1
    start_date: date
    auto_post: bool = False

    @model_validator(mode="after")
    def _check_service_or_category(self) -> Self:
        if (self.service_id is None) != (self.plan_id is None):
            raise ValueError("service_id and plan_id go together")
        if (self.service_id is None) == (self.category is None):
            raise ValueError("Send either service_id and plan_id, or category")
        return self


class CategoryCostRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    category_id: uuid.UUID
    monthly_minor: int


class CurrencyCostRead(BaseModel):
    """What the active subscriptions in one currency cost on average."""

    model_config = ConfigDict(from_attributes=True)

    currency: str
    monthly_minor: int
    yearly_minor: int
    subscription_count: int
    categories: list[CategoryCostRead] = Field(description="Most expensive first.")


class SubscriptionCostRead(BaseModel):
    recurring_payment_id: uuid.UUID
    monthly_minor: int = Field(description="Its amount converted to an average month.")
    yearly_minor: int


class SubscriptionSummaryRead(BaseModel):
    totals: list[CurrencyCostRead] = Field(
        description="Active subscriptions, by currency code. With `convert`, at most one entry, in "
        "the user's default currency."
    )
    subscriptions: list[SubscriptionCostRead] = Field(
        description="Active, then paused; each most expensive first within its currency. Always in "
        "the subscription's own currency."
    )
    conversion: ConversionRead | None = Field(description="`null` unless `convert` was set.")
