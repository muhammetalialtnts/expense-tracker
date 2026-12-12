import uuid
from datetime import datetime
from typing import Annotated, Any

from pydantic import AfterValidator, BaseModel, ConfigDict, StringConstraints, field_validator
from pydantic.json_schema import SkipJsonSchema

from app.domain.dates import parse_timezone
from app.domain.money import normalize_currency
from app.modules.auth.schemas import PASSWORD_MAX_LENGTH, DisplayName, NewPassword


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    name: str
    default_currency: str
    timezone: str
    created_at: datetime
    needs_setup: bool


def _validate_timezone(name: str) -> str:
    parse_timezone(name)
    return name


# Both helpers raise ValueError subclasses, which Pydantic turns into 422 VALIDATION_ERROR.
CurrencyCode = Annotated[str, AfterValidator(normalize_currency)]
TimezoneName = Annotated[str, AfterValidator(_validate_timezone)]
CurrentPassword = Annotated[str, StringConstraints(min_length=1, max_length=PASSWORD_MAX_LENGTH)]


class UserUpdate(BaseModel):
    """Only the fields sent are changed. Fields cannot be cleared, so `null` is rejected."""

    model_config = ConfigDict(extra="forbid")

    # `| SkipJsonSchema[None]` lets "not sent" default to None without advertising `null` as a
    # valid value in the OpenAPI schema; `_reject_null` refuses it when actually sent.
    name: DisplayName | SkipJsonSchema[None] = None
    default_currency: CurrencyCode | SkipJsonSchema[None] = None
    timezone: TimezoneName | SkipJsonSchema[None] = None

    @field_validator("name", "default_currency", "timezone", mode="before")
    @classmethod
    def _reject_null(cls, value: Any) -> Any:  # Any: runs before Pydantic has parsed the input.
        if value is None:
            raise ValueError("Field cannot be null; omit it to leave it unchanged")
        return value


class PasswordChange(BaseModel):
    current_password: CurrentPassword
    new_password: NewPassword


class AccountDelete(BaseModel):
    password: CurrentPassword
