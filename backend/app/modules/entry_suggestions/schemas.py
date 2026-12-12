import uuid
from datetime import date

from pydantic import BaseModel

from app.domain.entry_suggestion import SuggestedType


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
