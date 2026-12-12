from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class ConversionRead(BaseModel):
    """How amounts in other currencies were converted. Converted amounts are approximate."""

    model_config = ConfigDict(from_attributes=True)

    rate_date: date | None = Field(
        description="Day of the newest rate that could be used; `null` if there is none."
    )
    missing_currencies: list[str] = Field(
        description="Currencies left out because a rate is missing for them or for the target."
    )


class LatestRateRead(BaseModel):
    currency: str
    rate: Decimal = Field(
        description="What one unit costs in `base_currency`, as a decimal string.", gt=0
    )


class LatestRatesRead(BaseModel):
    base_currency: str
    rate_date: date | None = Field(description="Day of the newest rates; `null` if there are none.")
    rates: list[LatestRateRead] = Field(description="The most used currencies first.")
