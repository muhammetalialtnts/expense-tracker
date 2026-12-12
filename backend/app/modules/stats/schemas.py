import uuid
from datetime import date
from enum import StrEnum

from pydantic import BaseModel, Field

from app.models import CategoryKind
from app.modules.exchange_rates.schemas import ConversionRead
from app.modules.users.schemas import CurrencyCode


class StatsInterval(StrEnum):
    DAY = "day"
    WEEK = "week"
    MONTH = "month"


class StatsFilters(BaseModel):
    """Query parameters every statistics endpoint shares. Dates are inclusive.

    No `extra="forbid"`: FastAPI would then reject each endpoint's own extra parameters."""

    date_from: date | None = Field(
        default=None, description="Defaults to the first day of the current month (user timezone)."
    )
    date_to: date | None = Field(
        default=None, description="Defaults to the last day of the current month (user timezone)."
    )
    currency: CurrencyCode | None = Field(
        default=None,
        description="The currency of the response. Defaults to the user's default currency.",
    )
    convert: bool = Field(
        default=False,
        description="Also count amounts in other currencies, converted at the rate of their day. "
        "Otherwise only amounts in `currency` are counted.",
    )


class StatsPeriodRead(BaseModel):
    date_from: date
    date_to: date
    currency: str
    conversion: ConversionRead | None = Field(description="`null` unless `convert` was set.")


class PeriodTotals(BaseModel):
    date_from: date
    date_to: date
    income_minor: int
    expense_minor: int
    net_minor: int = Field(description="`income_minor - expense_minor`.")


class TotalsChange(BaseModel):
    income_minor: int
    expense_minor: int
    net_minor: int
    income_percent: int | None = Field(
        description="Whole percent, rounded; `null` when the previous period's value is 0."
    )
    expense_percent: int | None
    net_percent: int | None = Field(description="Measured against the previous net's size.")


class SummaryRead(StatsPeriodRead):
    """Income and expense in the period (transfers excluded), and the change from the previous
    period of the same length."""

    income_minor: int
    expense_minor: int
    net_minor: int
    previous: PeriodTotals
    change: TotalsChange


class CategoryTotal(BaseModel):
    category_id: uuid.UUID = Field(description="A top-level category; includes subcategories.")
    name: str
    color: str
    icon: str
    total_minor: int


class ByCategoryRead(StatsPeriodRead):
    kind: CategoryKind
    total_minor: int
    categories: list[CategoryTotal] = Field(description="Largest first; only non-zero totals.")


class ByCategoryFilters(StatsFilters):
    kind: CategoryKind = CategoryKind.EXPENSE


class TimeseriesFilters(StatsFilters):
    interval: StatsInterval = StatsInterval.DAY


class TimeseriesPoint(BaseModel):
    period_start: date = Field(
        description="First day of the bucket (weeks start on Monday). The first and last buckets "
        "only count the days inside the requested range."
    )
    income_minor: int
    expense_minor: int
    net_minor: int


class TimeseriesRead(StatsPeriodRead):
    interval: StatsInterval
    points: list[TimeseriesPoint]


class BalanceHistoryFilters(StatsFilters):
    account_id: uuid.UUID | None = Field(
        default=None,
        description="One account (its own currency). Without it: every account in `currency`, "
        "archived ones included.",
    )


class BalancePoint(BaseModel):
    day: date
    balance_minor: int = Field(description="Balance at the end of the day.")


class BalanceHistoryRead(StatsPeriodRead):
    account_id: uuid.UUID | None
    points: list[BalancePoint]
