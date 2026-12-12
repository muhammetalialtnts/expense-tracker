"""Converting amounts between currencies. Rates are `Decimal`: lira for one unit of a currency.

Every stored rate is against the lira, so other pairs go through it (EUR → TRY → USD).
"""

from decimal import ROUND_HALF_UP, Context, Decimal

from app.domain.money import from_minor_units, to_minor_units

#: The currency all rates are quoted in; its own rate is 1 and is never stored.
RATE_CURRENCY = "TRY"
#: Digits kept of a rate between two currencies; enough for any that people look at.
_CROSS_RATE_DIGITS = 8


def convert_minor(
    amount_minor: int, source: str, target: str, *, source_rate: Decimal, target_rate: Decimal
) -> int:
    """`amount_minor` of `source` in minor units of `target`, rounded half away from zero."""
    if source_rate <= 0 or target_rate <= 0:
        raise ValueError("Exchange rates must be positive")
    if source == target:
        return amount_minor
    return to_minor_units(
        from_minor_units(amount_minor, source) * source_rate / target_rate, target
    )


def cross_rate(rate: Decimal, base_rate: Decimal) -> Decimal:
    """What one unit of a currency costs in the base currency, from their lira rates."""
    if rate <= 0 or base_rate <= 0:
        raise ValueError("Exchange rates must be positive")
    return Context(prec=_CROSS_RATE_DIGITS, rounding=ROUND_HALF_UP).divide(rate, base_rate)
