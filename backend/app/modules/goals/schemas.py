import uuid
from datetime import date, datetime
from typing import Annotated, Any

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator
from pydantic.json_schema import SkipJsonSchema

from app.core.fields import AmountMinor, PositiveAmountMinor
from app.domain.savings_goal import MonthlyPlan
from app.models.savings_goal import GOAL_NAME_MAX_LENGTH, GOAL_NOTE_MAX_LENGTH
from app.modules.users.schemas import CurrencyCode

GoalName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=GOAL_NAME_MAX_LENGTH)
]
EntryNote = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=GOAL_NOTE_MAX_LENGTH)
]


class GoalCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: GoalName
    target_amount_minor: PositiveAmountMinor
    currency: CurrencyCode | None = Field(
        default=None, description="Defaults to the user's default currency."
    )
    target_date: date | None = None


class GoalUpdate(BaseModel):
    """Only the fields sent are changed. `target_date` may be `null` to remove the date.

    The currency can only change while the goal has no entries."""

    model_config = ConfigDict(extra="forbid")

    name: GoalName | SkipJsonSchema[None] = None
    target_amount_minor: PositiveAmountMinor | SkipJsonSchema[None] = None
    currency: CurrencyCode | SkipJsonSchema[None] = None
    target_date: date | None = None

    @field_validator("name", "target_amount_minor", "currency", mode="before")
    @classmethod
    def _reject_null(cls, value: Any) -> Any:  # Any: runs before Pydantic has parsed the input.
        if value is None:
            raise ValueError("Field cannot be null; omit it to leave it unchanged")
        return value


class GoalRead(BaseModel):
    id: uuid.UUID
    name: str
    target_amount_minor: int
    currency: str
    target_date: date | None
    saved_minor: int = Field(description="The sum of the goal's entries; never below zero.")
    remaining_minor: int = Field(description="Target minus saved; 0 once the goal is reached.")
    is_reached: bool
    percent_saved: int = Field(
        description="Whole percent of the target saved, rounded down: 100 only once reached."
    )
    monthly_plan: MonthlyPlan = Field(
        description="`save_monthly`: `monthly_amount_minor` is set. Otherwise it is `null`: "
        "`no_target_date`, `reached`, or `overdue` (the target month has passed)."
    )
    monthly_amount_minor: int | None = Field(
        description="To save in each month up to the target month, this month included, rounded up."
    )
    created_at: datetime
    updated_at: datetime


class EntryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    amount_minor: AmountMinor = Field(
        description="Positive adds money to the goal, negative takes money out. Not zero."
    )
    entry_date: date | None = Field(
        default=None, description="Defaults to today in the user's timezone."
    )
    note: EntryNote | None = None

    @field_validator("amount_minor")
    @classmethod
    def _reject_zero(cls, value: int) -> int:
        if value == 0:
            raise ValueError("The amount cannot be zero")
        return value


class EntryRead(BaseModel):
    id: uuid.UUID
    goal_id: uuid.UUID
    amount_minor: int
    entry_date: date
    note: str | None
    created_at: datetime
