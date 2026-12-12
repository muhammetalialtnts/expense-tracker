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
    subject: str | None = Field(
        description="The budget's category or the payment's name; `null` for a subscription summary"
    )
    amount_minor: int = Field(
        description=(
            "Spent from the budget, the payment's amount, the month's subscription total, "
            "or what the subscription pays now (price change)"
        )
    )
    limit_minor: int | None = Field(
        description="The budget's limit including any carry-over, or the new catalogue price"
    )
    currency: str
    event_date: date = Field(
        description=(
            "The payment's due or renewal date, the first day of the month it is about, "
            "or the day the catalogue price was checked"
        )
    )
    read_at: datetime | None
    created_at: datetime


class UnreadCount(BaseModel):
    unread_count: int


class NotificationsDelete(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ids: list[uuid.UUID] = Field(min_length=1, max_length=MAX_PAGE_SIZE)
