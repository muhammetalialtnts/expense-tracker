"""Money helpers. Amounts are stored and computed as integer minor units (e.g. cents).

`Decimal` is used only at the edges: to parse user input and to render plain decimal strings.
Floats are rejected everywhere because they cannot represent most decimal amounts exactly.
"""

from collections.abc import Mapping
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from types import MappingProxyType

# ISO 4217 minor-unit exponents for the currencies the app supports. Only currencies whose
# ISO exponent matches what browsers' Intl.NumberFormat uses are listed, so the frontend's
# formatting always agrees with the backend.
# Largest amount the API accepts: amounts must stay exact as JavaScript numbers in the frontend.
MAX_SAFE_AMOUNT_MINOR = 2**53 - 1

CURRENCY_EXPONENTS: Mapping[str, int] = MappingProxyType(
    {
        "AED": 2,
        "AUD": 2,
        "BHD": 3,
        "BRL": 2,
        "CAD": 2,
        "CHF": 2,
        "CLP": 0,
        "CNY": 2,
        "CZK": 2,
        "DKK": 2,
        "EUR": 2,
        "GBP": 2,
        "INR": 2,
        "JOD": 3,
        "JPY": 0,
        "KRW": 0,
        "KWD": 3,
        "MXN": 2,
        "NOK": 2,
        "NZD": 2,
        "OMR": 3,
        "PLN": 2,
        "SAR": 2,
        "SEK": 2,
        "SGD": 2,
        "TND": 3,
        "TRY": 2,
        "USD": 2,
        "VND": 0,
        "ZAR": 2,
    }
)


class UnsupportedCurrencyError(ValueError):
    def __init__(self, code: str) -> None:
        super().__init__(f"Unsupported currency: {code!r}")
        self.code = code


class InvalidAmountError(ValueError):
    pass


def normalize_currency(code: str) -> str:
    """Return the upper-case ISO code, or raise UnsupportedCurrencyError."""
    normalized = code.strip().upper()
    if normalized not in CURRENCY_EXPONENTS:
        raise UnsupportedCurrencyError(code)
    return normalized


def currency_exponent(code: str) -> int:
    return CURRENCY_EXPONENTS[normalize_currency(code)]


def _to_decimal(value: Decimal | str) -> Decimal:
    if isinstance(value, float | bool) or not isinstance(value, Decimal | str):
        raise TypeError(f"Expected Decimal or str, got {type(value).__name__}")
    try:
        amount = Decimal(value.strip()) if isinstance(value, str) else value
    except InvalidOperation as exc:
        raise InvalidAmountError(f"Not a number: {value!r}") from exc
    if not amount.is_finite():
        raise InvalidAmountError(f"Amount must be finite: {value!r}")
    return amount


def parse_amount(value: Decimal | str, currency: str) -> int:
    """Strictly convert user input to minor units; more decimals than the currency allows is an
    error (``"10.005"`` USD is rejected rather than silently rounded)."""
    amount = _to_decimal(value)
    scaled = amount.scaleb(currency_exponent(currency))
    if scaled != scaled.to_integral_value():
        raise InvalidAmountError(f"Too many decimal places for {normalize_currency(currency)}")
    return int(scaled)


def to_minor_units(value: Decimal | str, currency: str) -> int:
    """Convert a computed amount to minor units, rounding half away from zero."""
    scaled = _to_decimal(value).scaleb(currency_exponent(currency))
    return int(scaled.quantize(Decimal(1), rounding=ROUND_HALF_UP))


def from_minor_units(amount_minor: int, currency: str) -> Decimal:
    if isinstance(amount_minor, bool) or not isinstance(amount_minor, int):
        raise TypeError(f"Expected int minor units, got {type(amount_minor).__name__}")
    exponent = currency_exponent(currency)
    return Decimal(amount_minor).scaleb(-exponent).quantize(Decimal(1).scaleb(-exponent))


def format_minor_units(amount_minor: int, currency: str) -> str:
    """Plain decimal string with the currency's number of decimals, e.g. ``"-12.50"``.

    Locale-aware display (symbols, grouping) is the frontend's job (`lib/money.ts`)."""
    return str(from_minor_units(amount_minor, currency))
