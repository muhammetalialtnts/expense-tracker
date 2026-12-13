import uuid
from datetime import date, datetime
from typing import Annotated, Self

from pydantic import BaseModel, ConfigDict, Field, StrictInt, StringConstraints, model_validator

from app.core.fields import PositiveAmountMinor
from app.domain.money import MAX_SAFE_AMOUNT_MINOR
from app.models.shared_expense import DESCRIPTION_MAX_LENGTH, SplitMode
from app.modules.users.schemas import CurrencyCode

MAX_MEMBERS = 20

Description = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=DESCRIPTION_MAX_LENGTH)
]
ShareAmountMinor = Annotated[StrictInt, Field(ge=0, le=MAX_SAFE_AMOUNT_MINOR)]


class ShareWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    member_id: uuid.UUID
    amount_minor: ShareAmountMinor


class SplitWrite(BaseModel):
    """Equal: send `member_ids` (everyone who shares the cost, the payer too if they do).
    Exact: send `shares` that add up to the transaction's amount."""

    model_config = ConfigDict(extra="forbid")

    household_id: uuid.UUID
    description: Description = Field(
        description="What the household sees instead of the payee, category and note"
    )
    split_mode: SplitMode
    member_ids: list[uuid.UUID] | None = Field(default=None, min_length=1, max_length=MAX_MEMBERS)
    shares: list[ShareWrite] | None = Field(default=None, min_length=1, max_length=MAX_MEMBERS)

    @model_validator(mode="after")
    def _check_mode_fields(self) -> Self:
        if self.split_mode is SplitMode.EQUAL:
            if self.member_ids is None or self.shares is not None:
                raise ValueError("An equal split needs member_ids and no shares")
            if len(set(self.member_ids)) != len(self.member_ids):
                raise ValueError("A member can only appear once")
        else:
            if self.shares is None or self.member_ids is not None:
                raise ValueError("An exact split needs shares and no member_ids")
            if len({share.member_id for share in self.shares}) != len(self.shares):
                raise ValueError("A member can only appear once")
        return self


class ShareRead(BaseModel):
    member_id: uuid.UUID
    amount_minor: int


class SharedExpenseRead(BaseModel):
    """What the household sees of an expense: never the payer's account, category, payee, note,
    tags or transaction id."""

    id: uuid.UUID
    household_id: uuid.UUID
    description: str
    amount_minor: int
    currency: str
    occurred_on: date
    payer_member_id: uuid.UUID
    split_mode: SplitMode
    shares: list[ShareRead]
    created_at: datetime
    updated_at: datetime


class SettlementAccount(BaseModel):
    """Where the money left or arrived, for the signed-in user. The account has the payment's
    currency. Who paid also gives an expense category; who received doesn't (it is no income)."""

    model_config = ConfigDict(extra="forbid")

    account_id: uuid.UUID
    category_id: uuid.UUID | None = None


class SettlementCreate(SettlementAccount):
    """`occurred_on` defaults to today in your time zone."""

    from_member_id: uuid.UUID
    to_member_id: uuid.UUID
    amount_minor: PositiveAmountMinor
    currency: CurrencyCode
    occurred_on: date | None = None

    @model_validator(mode="after")
    def _check_different_members(self) -> Self:
        if self.from_member_id == self.to_member_id:
            raise ValueError("A settlement needs two different members")
        return self


class SettlementRead(BaseModel):
    id: uuid.UUID
    household_id: uuid.UUID
    from_member_id: uuid.UUID
    to_member_id: uuid.UUID
    amount_minor: int
    currency: str
    occurred_on: date
    recorded_by_member_id: uuid.UUID
    created_at: datetime
    is_in_my_account: bool = Field(description="You have it in one of your accounts")
    can_add_to_account: bool = Field(
        description="You are one of the two people and don't have it in an account yet"
    )


class BalanceRead(BaseModel):
    """Positive: the member is owed this much. Negative: they owe it. Per currency."""

    member_id: uuid.UUID
    currency: str
    amount_minor: int


class PaymentSuggestion(BaseModel):
    from_member_id: uuid.UUID
    to_member_id: uuid.UUID
    currency: str
    amount_minor: int


class BalancesRead(BaseModel):
    balances: list[BalanceRead] = Field(description="Adds up to zero within each currency")
    suggestions: list[PaymentSuggestion] = Field(
        description="A short list of payments that would settle everything, per currency"
    )
