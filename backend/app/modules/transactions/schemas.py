import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Annotated, Any, Self

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)
from pydantic.json_schema import SkipJsonSchema

from app.core.fields import PositiveAmountMinor
from app.models.tag import MAX_TAGS_PER_TRANSACTION
from app.models.transaction import NOTE_MAX_LENGTH, PAYEE_MAX_LENGTH
from app.modules.tags.schemas import TagSummary

SEARCH_MAX_LENGTH = 100


class TransactionType(StrEnum):
    EXPENSE = "expense"
    INCOME = "income"
    TRANSFER = "transfer"
    # Money paid back in a household. Made from a settlement only, never with POST /transactions.
    REPAYMENT = "repayment"


class TransactionSort(StrEnum):
    """`-` means descending. Ties are broken by newest created first."""

    OCCURRED_ON_DESC = "-occurred_on"
    OCCURRED_ON = "occurred_on"
    AMOUNT_DESC = "-amount"
    AMOUNT = "amount"
    CREATED_AT_DESC = "-created_at"
    CREATED_AT = "created_at"


def _blank_to_none(value: Any) -> Any:  # Any: runs before Pydantic has parsed the input.
    """Optional text fields: whitespace-only means "no value"."""
    if isinstance(value, str) and not value.strip():
        return None
    return value


Payee = Annotated[str, StringConstraints(strip_whitespace=True, max_length=PAYEE_MAX_LENGTH)]
Note = Annotated[str, StringConstraints(strip_whitespace=True, max_length=NOTE_MAX_LENGTH)]


def _unique_tag_ids(tag_ids: list[uuid.UUID]) -> list[uuid.UUID]:
    """Repeated ids count once, in the order first given."""
    unique = list(dict.fromkeys(tag_ids))
    if len(unique) > MAX_TAGS_PER_TRANSACTION:
        raise ValueError(f"A transaction can have at most {MAX_TAGS_PER_TRANSACTION} tags")
    return unique


TagIds = Annotated[list[uuid.UUID], AfterValidator(_unique_tag_ids)]


class TransactionCreate(BaseModel):
    """Transfers need `to_account_id` and no category; expenses and income need a category."""

    model_config = ConfigDict(extra="forbid")

    type: TransactionType
    account_id: uuid.UUID
    to_account_id: uuid.UUID | None = None
    category_id: uuid.UUID | None = None
    amount_minor: PositiveAmountMinor
    occurred_on: date
    payee: Payee | None = None
    note: Note | None = None
    tag_ids: TagIds = Field(default_factory=list)

    _blank_text = field_validator("payee", "note", mode="before")(_blank_to_none)

    @model_validator(mode="after")
    def _check_type_fields(self) -> Self:
        if self.type is TransactionType.REPAYMENT:
            raise ValueError("A repayment is added from a household payment")
        if self.type is TransactionType.TRANSFER:
            if self.to_account_id is None:
                raise ValueError("A transfer needs to_account_id")
            if self.category_id is not None:
                raise ValueError("A transfer has no category")
        else:
            if self.category_id is None:
                raise ValueError("Expenses and income need a category_id")
            if self.to_account_id is not None:
                raise ValueError("Only transfers have a to_account_id")
        return self


class TransactionUpdate(BaseModel):
    """Only the fields sent are changed; `payee` and `note` may be cleared with `null`.

    The type is fixed after creation. `to_account_id` applies to transfers only and `category_id`
    to expenses and income only. `tag_ids` replaces the transaction's tags (`[]` removes them all)
    and is left alone when omitted."""

    model_config = ConfigDict(extra="forbid")

    account_id: uuid.UUID | SkipJsonSchema[None] = None
    to_account_id: uuid.UUID | SkipJsonSchema[None] = None
    category_id: uuid.UUID | SkipJsonSchema[None] = None
    amount_minor: PositiveAmountMinor | SkipJsonSchema[None] = None
    occurred_on: date | SkipJsonSchema[None] = None
    payee: Payee | None = None
    note: Note | None = None
    tag_ids: TagIds | SkipJsonSchema[None] = None

    _blank_text = field_validator("payee", "note", mode="before")(_blank_to_none)

    @field_validator(
        "account_id",
        "to_account_id",
        "category_id",
        "amount_minor",
        "occurred_on",
        "tag_ids",
        mode="before",
    )
    @classmethod
    def _reject_null(cls, value: Any) -> Any:  # Any: runs before Pydantic has parsed the input.
        if value is None:
            raise ValueError("Field cannot be null; omit it to leave it unchanged")
        return value


class TransactionFilters(BaseModel):
    """Query parameters for `GET /transactions`. Dates are inclusive.

    No `extra="forbid"`: FastAPI would then reject the separate `page`/`page_size` parameters."""

    date_from: date | None = None
    date_to: date | None = None
    account_id: uuid.UUID | None = Field(
        default=None, description="Matches either side of a transfer."
    )
    category_id: uuid.UUID | None = Field(
        default=None, description="Also matches the category's subcategories."
    )
    type: TransactionType | None = None
    tag_id: uuid.UUID | None = Field(default=None, description="Only transactions with this tag.")
    q: (
        Annotated[str, StringConstraints(strip_whitespace=True, max_length=SEARCH_MAX_LENGTH)]
        | None
    ) = Field(default=None, description="Case-insensitive search in payee and note.")
    sort: TransactionSort = TransactionSort.OCCURRED_ON_DESC

    @model_validator(mode="after")
    def _check_date_range(self) -> Self:
        if self.date_from and self.date_to and self.date_from > self.date_to:
            raise ValueError("date_from must not be after date_to")
        return self


class TransactionRead(BaseModel):
    id: uuid.UUID
    type: TransactionType
    account_id: uuid.UUID
    to_account_id: uuid.UUID | None
    category_id: uuid.UUID | None
    amount_minor: int
    currency: str
    occurred_on: date
    payee: str | None
    note: str | None
    recurring_payment_id: uuid.UUID | None = Field(
        description="The recurring payment this transaction paid, if any."
    )
    occurrence_date: date | None = Field(
        description="Which due date of the recurring payment it paid."
    )
    tags: list[TagSummary] = Field(description="Sorted by name, ignoring case.")
    receipt_count: int = Field(description="How many receipts (photos or PDFs) are attached.")
    created_at: datetime
    updated_at: datetime
