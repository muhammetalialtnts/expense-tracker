from datetime import date

import pytest

from app.domain.display_format import display_date, display_money, display_month
from app.domain.localization import Language


@pytest.mark.parametrize(
    ("amount_minor", "currency", "english", "turkish"),
    [
        (123_456_750, "TRY", "₺1,234,567.50", "₺1.234.567,50"),
        (5, "USD", "$0.05", "$0,05"),
        (-150_000, "EUR", "-€1,500.00", "-€1.500,00"),
        (1500, "JPY", "JPY 1,500", "JPY 1.500"),
        (1_234_567, "KWD", "KWD 1,234.567", "KWD 1.234,567"),
    ],
)
def test_money(amount_minor: int, currency: str, english: str, turkish: str) -> None:
    assert display_money(amount_minor, currency, Language.EN) == english
    assert display_money(amount_minor, currency, Language.TR) == turkish


def test_dates() -> None:
    day = date(2026, 8, 5)
    assert display_date(day, Language.EN) == "5 August 2026"
    assert display_date(day, Language.TR) == "5 Ağustos 2026"
    assert display_month(day, Language.TR) == "Ağustos 2026"
