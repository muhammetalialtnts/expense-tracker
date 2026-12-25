import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field

from app.core.pagination import MAX_PAGE_SIZE
from app.models import NotificationKind


class NotificationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    kind: NotificationKind
    budget_id: uuid.UUID | None = Field(description="`null` once the budget is deleted")
    recurring_payment_id: uuid.UUID | None = Field(description="`null` once it is deleted")
    household_id: uuid.UUID | None = Field(description="Set for household news only")
    subject: str | None = Field(
        description=(
            "The budget's category, the payment's or product's name, the shared expense's "
            "description or the household's name; `null` for a subscription summary"
        )
    )
    actor_name: str | None = Field(description="The household member who did it")
    amount_minor: int | None = Field(
        description=(
            "Spent from the budget, the payment's amount, the month's subscription total, "
            "what the subscription pays now (price change), your share of a shared "
            "expense, or a product's new price; `null` when someone joined a household"
        )
    )
    limit_minor: int | None = Field(
        description=(
            "The budget's limit including any carry-over, the new catalogue price, or the shared "
            "expense's total, or a product's price before"
        )
    )
    currency: str | None
    event_date: date = Field(
        description=(
            "The payment's due or renewal date, the first day of the month it is about, "
            "the day the catalogue price was checked, or the day a product got cheaper"
        )
    )
    read_at: datetime | None
    created_at: datetime


class UnreadCount(BaseModel):
    unread_count: int


class NotificationsDelete(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ids: list[uuid.UUID] = Field(min_length=1, max_length=MAX_PAGE_SIZE)
