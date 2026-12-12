import re
import uuid
from datetime import date, datetime
from typing import Annotated, Any

from pydantic import (
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    PlainSerializer,
    WithJsonSchema,
    field_validator,
)
from pydantic.json_schema import SkipJsonSchema

from app.core.fields import PositiveAmountMinor
from app.modules.users.schemas import CurrencyCode

YEAR_MONTH_PATTERN = r"^\d{4}-(0[1-9]|1[0-2])$"
_YEAR_MONTH = re.compile(YEAR_MONTH_PATTERN)


def _parse_year_month(value: Any) -> date:  # Any: runs before Pydantic has parsed the input.
    """`"2026-01"` → 1 January 2026. A `date` (from the database) must already be a first day."""
    if isinstance(value, date):
        if value.day != 1:
            raise ValueError("A month is stored as its first day")
        return value
    if not isinstance(value, str) or not _YEAR_MONTH.fullmatch(value):
        raise ValueError("Expected a month as YYYY-MM")
    year, month = value.split("-")
    return date(int(year), int(month), 1)


# A calendar month, written `YYYY-MM` in the API and held as the month's first day in Python.
YearMonth = Annotated[
    date,
    BeforeValidator(_parse_year_month),
    PlainSerializer(lambda month: month.strftime("%Y-%m"), return_type=str, when_used="json"),
    WithJsonSchema({"type": "string", "pattern": YEAR_MONTH_PATTERN, "examples": ["2026-01"]}),
]


class BudgetCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category_id: uuid.UUID = Field(description="An expense category; covers its subcategories.")
    month: YearMonth
    amount_minor: PositiveAmountMinor
    currency: CurrencyCode | None = Field(
        default=None,
        description="Defaults to the user's default currency. Only spending in this currency "
        "counts toward the budget.",
    )
    rollover: bool = Field(
        default=False,
        description="Add the unspent part of last month's budget for the same category.",
    )
    repeats: bool = Field(
        default=False,
        description="Create the same budget in every following month, as each month begins.",
    )


class BudgetUpdate(BaseModel):
    """Only the fields sent are changed. Category, month and currency are fixed.

    If the budget repeats, a new amount or rollover also applies to the months after it."""

    model_config = ConfigDict(extra="forbid")

    amount_minor: PositiveAmountMinor | SkipJsonSchema[None] = None
    rollover: bool | SkipJsonSchema[None] = None
    repeats: bool | SkipJsonSchema[None] = Field(
        default=None,
        description="`true` repeats the budget every month from now on; `false` creates no more "
        "months and keeps the existing ones.",
    )

    @field_validator("amount_minor", "rollover", "repeats", mode="before")
    @classmethod
    def _reject_null(cls, value: Any) -> Any:  # Any: runs before Pydantic has parsed the input.
        if value is None:
            raise ValueError("Field cannot be null; omit it to leave it unchanged")
        return value


class BudgetFilters(BaseModel):
    """No `extra="forbid"`: FastAPI would then reject the separate `page`/`page_size` parameters."""

    month: YearMonth | None = Field(
        default=None, description="Defaults to the current month in the user's timezone."
    )


class BudgetRead(BaseModel):
    id: uuid.UUID
    category_id: uuid.UUID
    month: YearMonth
    amount_minor: int
    currency: str
    rollover: bool
    repeats: bool = Field(description="Whether following months get the same budget.")
    carried_over_minor: int = Field(
        description="Unspent amount of last month's budget added to this one (0 without rollover)."
    )
    spent_minor: int = Field(
        description="Expenses in the category and its subcategories, in the budget's currency."
    )
    remaining_minor: int = Field(
        description="`amount_minor + carried_over_minor - spent_minor`; negative when overspent."
    )
    percent_used: int = Field(
        description="Whole percent of `amount_minor + carried_over_minor` spent, rounded down."
    )
    created_at: datetime
    updated_at: datetime
