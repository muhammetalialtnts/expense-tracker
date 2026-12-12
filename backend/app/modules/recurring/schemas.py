import uuid
from datetime import date, datetime
from typing import Annotated, Any, Self

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)
from pydantic.json_schema import SkipJsonSchema

from app.core.fields import PositiveAmountMinor
from app.domain.schedule import MAX_INTERVAL, Frequency
from app.models.recurring_payment import RECURRING_NAME_MAX_LENGTH, RecurringStatus, RecurringType
from app.models.transaction import PAYEE_MAX_LENGTH
from app.modules.transactions.schemas import TransactionRead

RecurringName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=RECURRING_NAME_MAX_LENGTH),
]
Payee = Annotated[str, StringConstraints(strip_whitespace=True, max_length=PAYEE_MAX_LENGTH)]
Interval = Annotated[int, Field(strict=True, ge=1, le=MAX_INTERVAL)]

UPCOMING_DEFAULT_DAYS = 30
#: Up to a year ahead (a leap year's worth of days).
UPCOMING_MAX_DAYS = 366


def _blank_to_none(value: Any) -> Any:  # Any: runs before Pydantic has parsed the input.
    if isinstance(value, str) and not value.strip():
        return None
    return value


class RecurringPaymentCreate(BaseModel):
    """The first due date is the start date, or the first occurrence from today if it started
    in the past: earlier occurrences are not posted (record them as transactions if needed)."""

    model_config = ConfigDict(extra="forbid")

    name: RecurringName
    type: RecurringType
    account_id: uuid.UUID
    category_id: uuid.UUID
    amount_minor: PositiveAmountMinor
    payee: Payee | None = None
    frequency: Frequency
    interval: Interval = 1
    start_date: date
    end_date: date | None = None
    auto_post: bool = False

    _blank_payee = field_validator("payee", mode="before")(_blank_to_none)

    @model_validator(mode="after")
    def _check_dates(self) -> Self:
        if self.end_date is not None and self.end_date < self.start_date:
            raise ValueError("end_date must not be before start_date")
        return self


class RecurringPaymentUpdate(BaseModel):
    """Only the fields sent are changed; `payee` and `end_date` may be cleared with `null`.

    The type is fixed after creation. Changing the schedule recalculates the next due date."""

    model_config = ConfigDict(extra="forbid")

    name: RecurringName | SkipJsonSchema[None] = None
    account_id: uuid.UUID | SkipJsonSchema[None] = None
    category_id: uuid.UUID | SkipJsonSchema[None] = None
    amount_minor: PositiveAmountMinor | SkipJsonSchema[None] = None
    payee: Payee | None = None
    frequency: Frequency | SkipJsonSchema[None] = None
    interval: Interval | SkipJsonSchema[None] = None
    start_date: date | SkipJsonSchema[None] = None
    end_date: date | None = None
    auto_post: bool | SkipJsonSchema[None] = None

    _blank_payee = field_validator("payee", mode="before")(_blank_to_none)

    @field_validator(
        "name",
        "account_id",
        "category_id",
        "amount_minor",
        "frequency",
        "interval",
        "start_date",
        "auto_post",
        mode="before",
    )
    @classmethod
    def _reject_null(cls, value: Any) -> Any:  # Any: runs before Pydantic has parsed the input.
        if value is None:
            raise ValueError("Field cannot be null; omit it to leave it unchanged")
        return value


class RecurringPaymentFilters(BaseModel):
    status: RecurringStatus | None = None


class RecurringPaymentPay(BaseModel):
    """Record the current occurrence as paid. Both fields default to the payment's own values:
    the amount, and today (in the user's timezone) as the transaction date."""

    model_config = ConfigDict(extra="forbid")

    amount_minor: PositiveAmountMinor | None = None
    occurred_on: date | None = None


class RecurringPaymentUndo(BaseModel):
    """Names the transaction to undo, so a repeated request can't undo an earlier payment too."""

    model_config = ConfigDict(extra="forbid")

    transaction_id: uuid.UUID


class LastPaymentRead(BaseModel):
    """The transaction that paid the latest occurrence: the one that can be undone."""

    transaction_id: uuid.UUID
    occurrence_date: date
    occurred_on: date
    amount_minor: int
    currency: str


class RecurringPaymentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    type: RecurringType
    account_id: uuid.UUID
    category_id: uuid.UUID
    amount_minor: int
    currency: str
    payee: str | None
    frequency: Frequency
    interval: int
    start_date: date
    end_date: date | None
    next_due_date: date | None = Field(description="`null` once the payment has ended.")
    auto_post: bool
    status: RecurringStatus
    is_subscription: bool
    catalogue_service_id: str | None = Field(
        description="The subscription's service in the catalogue; `null` for the user's own."
    )
    catalogue_plan_id: str | None
    last_payment: LastPaymentRead | None = Field(
        default=None, description="`null` when no transaction is linked to the payment."
    )
    created_at: datetime
    updated_at: datetime


class UpcomingFilters(BaseModel):
    days: int = Field(
        default=UPCOMING_DEFAULT_DAYS,
        ge=1,
        le=UPCOMING_MAX_DAYS,
        description="Length of the window in days, starting today (in the user's timezone).",
    )


class UpcomingOccurrenceRead(BaseModel):
    """One unpaid occurrence of a recurring payment."""

    recurring_payment_id: uuid.UUID
    name: str
    type: RecurringType
    account_id: uuid.UUID
    category_id: uuid.UUID
    amount_minor: int
    currency: str
    payee: str | None
    auto_post: bool
    due_date: date
    is_overdue: bool = Field(description="Fell due before today and has not been paid yet.")


class UpcomingTotalRead(BaseModel):
    """Sum of the listed occurrences in one currency (no conversion between currencies)."""

    currency: str
    expense_minor: int
    income_minor: int


class UpcomingPaymentsRead(BaseModel):
    """Unpaid occurrences of active payments from `start_date` (today) through `end_date`, plus
    overdue ones (before today), sorted by due date. `totals` cover every listed occurrence."""

    start_date: date
    end_date: date
    occurrences: list[UpcomingOccurrenceRead]
    totals: list[UpcomingTotalRead]


class RecurringPaymentPaid(BaseModel):
    """The payment (moved on to its next due date) and the transaction that paid the occurrence."""

    recurring_payment: RecurringPaymentRead
    transaction: TransactionRead
