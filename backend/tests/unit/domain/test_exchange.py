from decimal import Decimal

import pytest

from app.domain.exchange import convert_minor


@pytest.mark.parametrize(
    ("amount", "source", "target", "source_rate", "target_rate", "expected"),
    [
        (7_000, "EUR", "TRY", "55.4255", "1", 387_979),  # 3879.785 rounds away from zero
        (-7_000, "EUR", "TRY", "55.4255", "1", -387_979),
        (387_979, "TRY", "EUR", "1", "55.4255", 7_000),
        (7_000, "EUR", "USD", "44", "40", 7_700),
        (1_000, "JPY", "TRY", "0.31", "1", 31_000),  # yen have no decimals
        (1_000, "KWD", "TRY", "160", "1", 16_000),  # dinars have three
        (0, "USD", "TRY", "51", "1", 0),
        (123, "USD", "USD", "51", "51", 123),
    ],
)
def test_converts_through_the_lira(
    amount: int, source: str, target: str, source_rate: str, target_rate: str, expected: int
) -> None:
    converted = convert_minor(
        amount, source, target, source_rate=Decimal(source_rate), target_rate=Decimal(target_rate)
    )

    assert converted == expected


@pytest.mark.parametrize("rates", [("0", "1"), ("1", "0"), ("-1", "1")])
def test_rates_must_be_positive(rates: tuple[str, str]) -> None:
    with pytest.raises(ValueError, match="positive"):
        convert_minor(1, "USD", "TRY", source_rate=Decimal(rates[0]), target_rate=Decimal(rates[1]))
