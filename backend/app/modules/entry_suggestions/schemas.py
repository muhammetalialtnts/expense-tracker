import uuid
from datetime import date
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.domain.entry_suggestion import SuggestedType
from app.domain.localization import Language

TEXT_MIN_LENGTH = 1
TEXT_MAX_LENGTH = 200


class EntrySuggestionRead(BaseModel):
    """What the transaction form could start with. Every field may be `null`: not read, or not
    trusted. Nothing is saved; the user checks the values and saves."""

    type: SuggestedType | None
    #: In minor units of `currency`. Set together with `currency`.
    amount_minor: int | None
    currency: str | None
    occurred_on: date | None
    payee: str | None
    note: str | None
    #: One of the user's own categories, of the same kind as `type`.
    category_id: uuid.UUID | None
    #: One of the user's own active accounts.
    account_id: uuid.UUID | None


class TextSuggestionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True, min_length=TEXT_MIN_LENGTH, max_length=TEXT_MAX_LENGTH
        ),
    ] = Field(description="A sentence such as `450 market dün`.")
    language: Language = Language.EN
