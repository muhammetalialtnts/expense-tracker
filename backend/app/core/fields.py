"""Pydantic field types shared by request schemas."""

from typing import Annotated

from pydantic import Field, StrictInt

from app.domain.money import MAX_SAFE_AMOUNT_MINOR

# Strict: an amount in minor units must be a JSON integer, never 12.5 or "1250".
AmountMinor = Annotated[StrictInt, Field(ge=-MAX_SAFE_AMOUNT_MINOR, le=MAX_SAFE_AMOUNT_MINOR)]
PositiveAmountMinor = Annotated[StrictInt, Field(gt=0, le=MAX_SAFE_AMOUNT_MINOR)]
