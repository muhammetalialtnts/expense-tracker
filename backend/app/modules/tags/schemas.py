import uuid
from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints

from app.models.tag import TAG_NAME_MAX_LENGTH

TagName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=TAG_NAME_MAX_LENGTH)
]


class TagCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: TagName


class TagUpdate(BaseModel):
    """Renaming is the only change a tag has."""

    model_config = ConfigDict(extra="forbid")

    name: TagName


class TagRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    created_at: datetime
    updated_at: datetime


class TagSummary(BaseModel):
    """A tag as shown on a transaction."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
