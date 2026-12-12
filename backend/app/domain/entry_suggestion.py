"""Turning what an AI model says about a receipt or a sentence into a suggestion for the
transaction form. No I/O.

Everything the model says is outside input, so each value is checked on its own: a value that does
not pass becomes `None` ("not filled in"), never an error. The model only ever names accounts and
categories; the server looks the names up among the user's own rows.
"""

import re
import unicodedata
import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal
from enum import StrEnum

from app.domain.money import (
    MAX_SAFE_AMOUNT_MINOR,
    InvalidAmountError,
    UnsupportedCurrencyError,
    normalize_currency,
    parse_amount,
)
from app.domain.tags import tag_name_key

#: Same limits as the transaction's payee and note (a test keeps them equal).
PAYEE_MAX_LENGTH = 100
NOTE_MAX_LENGTH = 1000
#: A receipt may carry a date a little ahead of today (a wrong clock), but not months.
MAX_DAYS_IN_FUTURE = 31
MAX_DAYS_IN_PAST = 3660
_PLAIN_AMOUNT = re.compile(r"\d{1,15}(\.\d{1,6})?")
_SPACES = re.compile(r"\s+")
# The prompt shows an account as "Wallet [USD]"; a model may copy the bracket along.
_TRAILING_BRACKETS = re.compile(r"\s*\[[^\]]*\]\s*$")


class SuggestedType(StrEnum):
    """What the model may suggest. Transfers never are."""

    EXPENSE = "expense"
    INCOME = "income"


@dataclass(frozen=True)
class Choice:
    """An account or a category of the user that the model may pick, by its label."""

    id: uuid.UUID
    label: str
    #: The entry type a category belongs to; `None` for accounts.
    kind: SuggestedType | None = None


@dataclass(frozen=True)
class RawEntry:
    """What the model said, untouched. Every value may be anything."""

    entry_type: object = None
    amount: object = None
    currency: object = None
    occurred_on: object = None
    payee: object = None
    note: object = None
    category: object = None
    account: object = None


@dataclass(frozen=True)
class EntrySuggestionData:
    type: SuggestedType | None
    amount_minor: int | None
    currency: str | None
    occurred_on: date | None
    payee: str | None
    note: str | None
    category_id: uuid.UUID | None
    account_id: uuid.UUID | None


def _clean_text(value: object, max_length: int) -> str | None:
    if not isinstance(value, str):
        return None
    printable = "".join(c for c in value if not unicodedata.category(c).startswith("C") or c == " ")
    collapsed = _SPACES.sub(" ", printable).strip()
    return collapsed[:max_length].rstrip() or None


def _clean_type(value: object) -> SuggestedType | None:
    if not isinstance(value, str):
        return None
    return next((kind for kind in SuggestedType if kind.value == value.strip().lower()), None)


def _clean_currency(value: object, default_currency: str) -> str | None:
    """No currency at all means the user's own; one we don't support is not filled in."""
    if value is None:
        return default_currency
    if not isinstance(value, str):
        return None
    try:
        return normalize_currency(value)
    except UnsupportedCurrencyError:
        return None


def _clean_amount_minor(value: object, currency: str | None) -> int | None:
    """Plain digits with a dot, as the model is told to write them: no signs, no grouping."""
    if currency is None:
        return None
    if isinstance(value, int) and not isinstance(value, bool):
        value = str(value)
    if not isinstance(value, str) or not _PLAIN_AMOUNT.fullmatch(value.strip()):
        return None
    try:
        minor = parse_amount(Decimal(value.strip()), currency)
    except InvalidAmountError:
        return None
    return minor if 0 < minor <= MAX_SAFE_AMOUNT_MINOR else None


def _clean_date(value: object, today: date) -> date | None:
    if not isinstance(value, str):
        return None
    try:
        day = date.fromisoformat(value.strip())
    except ValueError:
        return None
    if (
        today - timedelta(days=MAX_DAYS_IN_PAST)
        <= day
        <= today + timedelta(days=MAX_DAYS_IN_FUTURE)
    ):
        return day
    return None


def find_choice(
    choices: Sequence[Choice], name: object, *, kind: SuggestedType | None = None
) -> Choice | None:
    """The choice with this label, ignoring case and Turkish dotted/dotless i. `kind` narrows
    categories to one entry type. A name that fits two choices fits none."""
    if not isinstance(name, str) or not name.strip():
        return None
    key = tag_name_key(_TRAILING_BRACKETS.sub("", name))
    found = [
        choice
        for choice in choices
        if tag_name_key(choice.label) == key and (kind is None or choice.kind is kind)
    ]
    return found[0] if len(found) == 1 else None


def build_suggestion(
    raw: RawEntry,
    *,
    today: date,
    default_currency: str,
    categories: Sequence[Choice],
    accounts: Sequence[Choice],
) -> EntrySuggestionData:
    entry_type = _clean_type(raw.entry_type)
    category = find_choice(categories, raw.category, kind=entry_type)
    if category is not None and entry_type is None:
        # The category says what kind of entry it is.
        entry_type = category.kind
    account = find_choice(accounts, raw.account)
    currency = _clean_currency(raw.currency, default_currency)
    amount_minor = _clean_amount_minor(raw.amount, currency)
    return EntrySuggestionData(
        type=entry_type,
        amount_minor=amount_minor,
        currency=currency if amount_minor is not None else None,
        occurred_on=_clean_date(raw.occurred_on, today),
        payee=_clean_text(raw.payee, PAYEE_MAX_LENGTH),
        note=_clean_text(raw.note, NOTE_MAX_LENGTH),
        category_id=category.id if category else None,
        account_id=account.id if account else None,
    )
