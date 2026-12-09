import uuid
from datetime import datetime
from typing import Annotated, Any

from pydantic import AfterValidator, BaseModel, ConfigDict, StringConstraints, field_validator
from pydantic.json_schema import SkipJsonSchema

from app.models.category import (
    CATEGORY_ICON_MAX_LENGTH,
    CATEGORY_NAME_MAX_LENGTH,
    ICON_PATTERN,
    CategoryKind,
)

CategoryName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=CATEGORY_NAME_MAX_LENGTH),
]
# Either case is accepted; values are stored lower-cased to match the database check.
# (StringConstraints checks `pattern` before `to_lower`, so lower-case in a validator instead.)
API_COLOR_PATTERN = "^#[0-9a-fA-F]{6}$"
HexColor = Annotated[
    str,
    StringConstraints(strip_whitespace=True, pattern=API_COLOR_PATTERN),
    AfterValidator(str.lower),
]
IconName = Annotated[
    str,
    StringConstraints(max_length=CATEGORY_ICON_MAX_LENGTH, pattern=ICON_PATTERN),
]


class CategoryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: CategoryName
    kind: CategoryKind
    color: HexColor
    icon: IconName
    parent_id: uuid.UUID | None = None


class CategoryUpdate(BaseModel):
    """Only the fields sent are changed. `parent_id: null` moves the category to the top level.

    The kind is fixed once created, because transactions and budgets depend on it."""

    model_config = ConfigDict(extra="forbid")

    name: CategoryName | SkipJsonSchema[None] = None
    color: HexColor | SkipJsonSchema[None] = None
    icon: IconName | SkipJsonSchema[None] = None
    parent_id: uuid.UUID | None = None

    @field_validator("name", "color", "icon", mode="before")
    @classmethod
    def _reject_null(cls, value: Any) -> Any:  # Any: runs before Pydantic has parsed the input.
        if value is None:
            raise ValueError("Field cannot be null; omit it to leave it unchanged")
        return value


class CategoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    kind: CategoryKind
    color: str
    icon: str
    parent_id: uuid.UUID | None
    created_at: datetime
    updated_at: datetime
