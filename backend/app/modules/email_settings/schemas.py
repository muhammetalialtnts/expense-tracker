from pydantic import BaseModel, ConfigDict, Field

from app.domain.localization import Language


class EmailSettingsRead(BaseModel):
    is_available: bool = Field(description="Whether this server can send emails at all")
    is_enabled: bool = Field(description="Off for everyone until they turn it on")
    is_confirmed: bool = Field(description="Whether the user opened the link sent to them")
    has_ai_explanations: bool = Field(
        description="Whether AI may explain the news in the emails, from the user's expenses"
    )


class EmailSettingsUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    is_enabled: bool
    language: Language = Field(description="The language the emails are written in")
    has_ai_explanations: bool | None = Field(
        default=None, description="Leave it out to keep it as it is. Needs AI features to be on."
    )


class EmailConfirmation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    token: str = Field(min_length=1, max_length=100)
