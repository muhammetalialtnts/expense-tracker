from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.domain.localization import Language
from app.modules.transactions.schemas import TransactionRead

QUERY_MIN_LENGTH = 2
QUERY_MAX_LENGTH = 200


class SemanticSearchCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    query: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True, min_length=QUERY_MIN_LENGTH, max_length=QUERY_MAX_LENGTH
        ),
    ] = Field(description="In the user's own words, e.g. `where is the receipt for the headphones`")
    language: Language = Field(default=Language.EN, description="The language of the help texts.")


class HelpArticleRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    title: str
    text: str


class SemanticSearchRead(BaseModel):
    #: The best match first. Empty when nothing fits.
    transactions: list[TransactionRead]
    help_articles: list[HelpArticleRead]
    #: False while older transactions still wait to be indexed; searching again continues.
    is_index_complete: bool
    #: Attached receipts whose text is not searchable until the AI has read them.
    unread_receipt_count: int


class ReceiptReadingsCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    language: Language = Language.EN


class ReceiptReadingsRead(BaseModel):
    read_count: int
    unread_receipt_count: int


class Picks(BaseModel):
    """What the model must return: numbers from the lists it was given."""

    transactions: list[int] = Field(default_factory=list)
    help: list[int] = Field(default_factory=list)
