from pydantic import BaseModel, ConfigDict, Field

from app.domain.localization import Language


class EmailSettingsRead(BaseModel):
    is_available: bool = Field(description="Whether this server can send emails at all")
    is_enabled: bool = Field(description="Off for everyone until they turn it on")
    is_confirmed: bool = Field(description="Whether the user opened the link sent to them")


class EmailSettingsUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    is_enabled: bool
    language: Language = Field(description="The language the emails are written in")


class EmailConfirmation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    token: str = Field(min_length=1, max_length=100)
