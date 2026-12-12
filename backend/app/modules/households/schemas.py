import uuid
from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.models.household import DISPLAY_NAME_MAX_LENGTH, HOUSEHOLD_NAME_MAX_LENGTH

INVITE_TOKEN_MAX_LENGTH = 200

HouseholdName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=HOUSEHOLD_NAME_MAX_LENGTH),
]


class HouseholdCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: HouseholdName


class HouseholdUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: HouseholdName


class MemberRead(BaseModel):
    """A person in the household. Past members stay in the list so old expenses can name them."""

    id: uuid.UUID
    display_name: str = Field(max_length=DISPLAY_NAME_MAX_LENGTH)
    is_active: bool
    is_me: bool
    joined_at: datetime
    left_at: datetime | None


class HouseholdRead(BaseModel):
    id: uuid.UUID
    name: str
    my_member_id: uuid.UUID = Field(description="Your member id: the payer of your expenses")
    member_count: int = Field(description="Active members only")
    created_at: datetime


class HouseholdDetail(HouseholdRead):
    members: list[MemberRead]


class InviteCreated(BaseModel):
    id: uuid.UUID
    token: str = Field(description="Shown only now: build the invite link from it")
    expires_at: datetime


class InviteRead(BaseModel):
    """An open invite. The token itself is never shown again."""

    id: uuid.UUID
    invited_by_member_id: uuid.UUID
    created_at: datetime
    expires_at: datetime


class InviteToken(BaseModel):
    model_config = ConfigDict(extra="forbid")

    token: str = Field(min_length=1, max_length=INVITE_TOKEN_MAX_LENGTH)


class InvitePreview(BaseModel):
    """All a person sees before joining."""

    household_name: str
    invited_by_name: str
