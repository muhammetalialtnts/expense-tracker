import uuid
from datetime import date

import pytest

from app.domain.entry_suggestion import (
    NOTE_MAX_LENGTH,
    PAYEE_MAX_LENGTH,
    Choice,
    EntrySuggestionData,
    RawEntry,
    SuggestedType,
    build_suggestion,
    find_choice,
)
from app.models.transaction import NOTE_MAX_LENGTH as MODEL_NOTE_MAX_LENGTH
from app.models.transaction import PAYEE_MAX_LENGTH as MODEL_PAYEE_MAX_LENGTH

TODAY = date(2026, 1, 15)
FOOD = Choice(uuid.uuid4(), "Food", SuggestedType.EXPENSE)
GROCERIES = Choice(uuid.uuid4(), "Food > Groceries", SuggestedType.EXPENSE)
SALARY = Choice(uuid.uuid4(), "Salary", SuggestedType.INCOME)
OTHER_EXPENSE = Choice(uuid.uuid4(), "Other", SuggestedType.EXPENSE)
OTHER_INCOME = Choice(uuid.uuid4(), "Other", SuggestedType.INCOME)
CATEGORIES = [FOOD, GROCERIES, SALARY, OTHER_EXPENSE, OTHER_INCOME]
WALLET = Choice(uuid.uuid4(), "Wallet")
CARD = Choice(uuid.uuid4(), "Kredi Kartı")
ACCOUNTS = [WALLET, CARD]


def build(**raw: object) -> EntrySuggestionData:
    return build_suggestion(
        RawEntry(**raw),
        today=TODAY,
        default_currency="USD",
        categories=CATEGORIES,
        accounts=ACCOUNTS,
    )


def test_the_limits_match_the_transaction_columns() -> None:
    assert PAYEE_MAX_LENGTH == MODEL_PAYEE_MAX_LENGTH
    assert NOTE_MAX_LENGTH == MODEL_NOTE_MAX_LENGTH


def test_a_complete_answer_becomes_a_complete_suggestion() -> None:
    suggestion = build_suggestion(
        RawEntry(
            entry_type="expense",
            amount="1250.50",
            currency="try",
            occurred_on="2026-01-14",
            payee="  Migros ",
            note="groceries",
            category="food > groceries",
            account="Kredi Kartı [TRY]",
        ),
        today=TODAY,
        default_currency="USD",
        categories=CATEGORIES,
        accounts=ACCOUNTS,
    )

    assert suggestion.type is SuggestedType.EXPENSE
    assert (suggestion.amount_minor, suggestion.currency) == (125050, "TRY")
    assert suggestion.occurred_on == date(2026, 1, 14)
    assert (suggestion.payee, suggestion.note) == ("Migros", "groceries")
    assert suggestion.category_id == GROCERIES.id
    assert suggestion.account_id == CARD.id


def test_an_empty_answer_fills_in_nothing() -> None:
    suggestion = build()

    assert suggestion.type is None
    assert suggestion.amount_minor is None
    assert suggestion.currency is None
    assert suggestion.occurred_on is None
    assert suggestion.category_id is None
    assert suggestion.account_id is None


@pytest.mark.parametrize(
    ("raw", "minor"),
    [
        ("4.50", 450),
        ("30000", 3_000_000),
        (" 12 ", 1200),
        (12, 1200),
        ("0.5", 50),
    ],
)
def test_plain_amounts_are_read_in_minor_units(raw: object, minor: int) -> None:
    assert build(amount=raw).amount_minor == minor


@pytest.mark.parametrize(
    "raw",
    [
        "1.250,50",
        "1,250.50",
        "12.345",
        "-5",
        "0",
        "0.00",
        "abc",
        "",
        "1e3",
        "NaN",
        4.5,
        True,
        None,
        ["4"],
        "9" * 20,
    ],
)
def test_other_amounts_are_not_filled_in(raw: object) -> None:
    assert build(amount=raw).amount_minor is None


def test_an_amount_without_a_currency_uses_the_default_one() -> None:
    suggestion = build(amount="10")

    assert (suggestion.amount_minor, suggestion.currency) == (1000, "USD")


def test_the_number_of_decimals_follows_the_currency() -> None:
    assert build(amount="500", currency="JPY").amount_minor == 500
    assert build(amount="500.5", currency="JPY").amount_minor is None


def test_an_unknown_currency_drops_the_amount_too() -> None:
    suggestion = build(amount="10", currency="XYZ")

    assert (suggestion.amount_minor, suggestion.currency) == (None, None)


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("2026-01-15", date(2026, 1, 15)),
        ("2026-02-10", date(2026, 2, 10)),
        ("2020-06-01", date(2020, 6, 1)),
        ("2027-01-15", None),
        ("1999-12-31", None),
        ("2026-02-30", None),
        ("15.01.2026", None),
        (20260115, None),
        (None, None),
    ],
)
def test_dates_must_be_sane(raw: object, expected: date | None) -> None:
    assert build(occurred_on=raw).occurred_on == expected


@pytest.mark.parametrize(
    ("raw", "expected"),
    [("expense", "expense"), (" Income ", "income"), ("transfer", None), (3, None), (None, None)],
)
def test_only_expense_and_income_are_suggested(raw: object, expected: str | None) -> None:
    suggestion = build(entry_type=raw)

    assert (suggestion.type.value if suggestion.type else None) == expected


def test_a_category_of_the_other_kind_is_dropped() -> None:
    suggestion = build(entry_type="income", category="Food")

    assert suggestion.type is SuggestedType.INCOME
    assert suggestion.category_id is None


def test_a_category_tells_the_type_when_there_is_none() -> None:
    suggestion = build(category="Salary")

    assert suggestion.type is SuggestedType.INCOME
    assert suggestion.category_id == SALARY.id


def test_a_name_that_fits_two_categories_fits_none() -> None:
    assert build(category="Other").category_id is None
    assert build(entry_type="income", category="Other").category_id == OTHER_INCOME.id


@pytest.mark.parametrize("name", ["kredi kartı", "KREDI KARTI", "Kredi Kartı  [TRY]"])
def test_names_ignore_case_the_turkish_i_and_a_copied_currency(name: str) -> None:
    assert find_choice(ACCOUNTS, name) == CARD


@pytest.mark.parametrize("name", ["Unknown", "", "  ", 4, None, "Wallet 2"])
def test_unknown_names_find_nothing(name: object) -> None:
    assert find_choice(ACCOUNTS, name) is None


def test_text_is_cleaned_and_shortened() -> None:
    suggestion = build(payee="a\x00b\n  c" + "x" * 200, note="   ")

    assert suggestion.payee is not None
    assert suggestion.payee.startswith("ab c")
    assert len(suggestion.payee) == PAYEE_MAX_LENGTH
    assert suggestion.note is None


def test_text_that_is_not_text_is_not_filled_in() -> None:
    suggestion = build(payee=["Migros"], note=12)

    assert (suggestion.payee, suggestion.note) == (None, None)
