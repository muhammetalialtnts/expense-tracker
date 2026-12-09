from decimal import Decimal

import pytest

from app.domain.money import (
    CURRENCY_EXPONENTS,
    InvalidAmountError,
    UnsupportedCurrencyError,
    currency_exponent,
    format_minor_units,
    from_minor_units,
    normalize_currency,
    parse_amount,
    to_minor_units,
)


class TestCurrencies:
    @pytest.mark.parametrize(
        ("code", "expected"), [("usd", "USD"), (" try ", "TRY"), ("JPY", "JPY")]
    )
    def test_normalize_currency(self, code: str, expected: str) -> None:
        assert normalize_currency(code) == expected

    @pytest.mark.parametrize("code", ["", "XXX", "US", "DOLLAR"])
    def test_unknown_currency_is_rejected(self, code: str) -> None:
        with pytest.raises(UnsupportedCurrencyError):
            normalize_currency(code)

    @pytest.mark.parametrize(("code", "expected"), [("USD", 2), ("JPY", 0), ("KWD", 3)])
    def test_currency_exponent(self, code: str, expected: int) -> None:
        assert currency_exponent(code) == expected

    def test_exponent_table_is_read_only(self) -> None:
        with pytest.raises(TypeError):
            CURRENCY_EXPONENTS["USD"] = 3  # type: ignore[index]


class TestParseAmount:
    @pytest.mark.parametrize(
        ("value", "currency", "expected"),
        [
            ("12.34", "USD", 1234),
            ("12.3", "EUR", 1230),
            ("12", "TRY", 1200),
            ("0", "USD", 0),
            ("0.00", "USD", 0),
            ("-12.34", "USD", -1234),
            ("1500", "JPY", 1500),
            ("1.234", "KWD", 1234),
            (" 7.50 ", "GBP", 750),
            (Decimal("99999999.99"), "USD", 9_999_999_999),
            ("1e2", "USD", 10_000),
        ],
    )
    def test_converts_to_minor_units(
        self, value: str | Decimal, currency: str, expected: int
    ) -> None:
        assert parse_amount(value, currency) == expected

    @pytest.mark.parametrize(
        ("value", "currency"),
        [("10.005", "USD"), ("1.5", "JPY"), ("1.2345", "KWD")],
    )
    def test_rejects_more_decimals_than_the_currency_has(self, value: str, currency: str) -> None:
        with pytest.raises(InvalidAmountError, match="decimal places"):
            parse_amount(value, currency)

    @pytest.mark.parametrize("value", ["", "abc", "1,50", "NaN", "Infinity", "-inf"])
    def test_rejects_non_numbers(self, value: str) -> None:
        with pytest.raises(InvalidAmountError):
            parse_amount(value, "USD")

    @pytest.mark.parametrize("value", [1.5, 0.1, True, 3])
    def test_rejects_floats_and_other_types(self, value: object) -> None:
        with pytest.raises(TypeError):
            parse_amount(value, "USD")  # type: ignore[arg-type]


class TestToMinorUnits:
    @pytest.mark.parametrize(
        ("value", "currency", "expected"),
        [
            ("10.004", "USD", 1000),
            ("10.005", "USD", 1001),
            ("10.015", "USD", 1002),
            ("-10.005", "USD", -1001),
            ("2.5", "JPY", 3),
            ("-2.5", "JPY", -3),
            ("0.0005", "KWD", 1),
            ("0.0004", "KWD", 0),
        ],
    )
    def test_rounds_half_away_from_zero(self, value: str, currency: str, expected: int) -> None:
        assert to_minor_units(value, currency) == expected

    def test_splitting_a_bill_three_ways(self) -> None:
        share = Decimal("100.00") / 3

        assert to_minor_units(share, "USD") == 3333


class TestFromMinorUnits:
    @pytest.mark.parametrize(
        ("amount_minor", "currency", "expected"),
        [
            (1234, "USD", Decimal("12.34")),
            (5, "USD", Decimal("0.05")),
            (-1234, "USD", Decimal("-12.34")),
            (0, "EUR", Decimal("0.00")),
            (1500, "JPY", Decimal("1500")),
            (1234, "KWD", Decimal("1.234")),
        ],
    )
    def test_converts_back_to_decimal(
        self, amount_minor: int, currency: str, expected: Decimal
    ) -> None:
        result = from_minor_units(amount_minor, currency)

        assert result == expected
        assert str(result) == str(expected)

    @pytest.mark.parametrize("value", [12.5, True, "100"])
    def test_rejects_non_integers(self, value: object) -> None:
        with pytest.raises(TypeError):
            from_minor_units(value, "USD")  # type: ignore[arg-type]

    @pytest.mark.parametrize("amount_minor", [0, 1, 99, -1, 123_456_789, -987_654_321])
    @pytest.mark.parametrize("currency", ["USD", "JPY", "KWD"])
    def test_round_trip(self, amount_minor: int, currency: str) -> None:
        text = format_minor_units(amount_minor, currency)

        assert parse_amount(text, currency) == amount_minor


@pytest.mark.parametrize(
    ("amount_minor", "currency", "expected"),
    [
        (123456, "USD", "1234.56"),
        (-1250, "TRY", "-12.50"),
        (0, "USD", "0.00"),
        (7, "USD", "0.07"),
        (1500, "JPY", "1500"),
        (1, "BHD", "0.001"),
    ],
)
def test_format_minor_units(amount_minor: int, currency: str, expected: str) -> None:
    assert format_minor_units(amount_minor, currency) == expected
