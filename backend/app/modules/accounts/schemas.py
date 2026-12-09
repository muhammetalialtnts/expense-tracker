import uuid
from datetime import datetime
from typing import Annotated, Any

from pydantic import BaseModel, ConfigDict, Field, StrictInt, StringConstraints, field_validator
from pydantic.json_schema import SkipJsonSchema

from app.models.account import ACCOUNT_NAME_MAX_LENGTH, AccountType
from app.modules.users.schemas import CurrencyCode

# Amounts must survive a round trip through JavaScript numbers in the frontend.
MAX_SAFE_AMOUNT_MINOR = 2**53 - 1

AccountName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=ACCOUNT_NAME_MAX_LENGTH)
]
# Strict: an amount in minor units must be a JSON integer, never 12.5 or "1250".
AmountMinor = Annotated[StrictInt, Field(ge=-MAX_SAFE_AMOUNT_MINOR, le=MAX_SAFE_AMOUNT_MINOR)]


class AccountCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: AccountName
    type: AccountType
    currency: CurrencyCode
    opening_balance_minor: AmountMinor = 0


class AccountUpdate(BaseModel):
    """Only the fields sent are changed. The currency is fixed once the account exists."""

    model_config = ConfigDict(extra="forbid")

    name: AccountName | SkipJsonSchema[None] = None
    type: AccountType | SkipJsonSchema[None] = None
    opening_balance_minor: AmountMinor | SkipJsonSchema[None] = None
    is_archived: bool | SkipJsonSchema[None] = None

    @field_validator("name", "type", "opening_balance_minor", "is_archived", mode="before")
    @classmethod
    def _reject_null(cls, value: Any) -> Any:  # Any: runs before Pydantic has parsed the input.
        if value is None:
            raise ValueError("Field cannot be null; omit it to leave it unchanged")
        return value


class AccountRead(BaseModel):
    id: uuid.UUID
    name: str
    type: AccountType
    currency: str
    opening_balance_minor: int
    current_balance_minor: int
    is_archived: bool
    created_at: datetime
    updated_at: datetime
