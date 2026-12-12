"""Converting amounts between currencies. Rates are `Decimal`: lira for one unit of a currency.

Every stored rate is against the lira, so other pairs go through it (EUR → TRY → USD).
"""

from decimal import Decimal

from app.domain.money import from_minor_units, to_minor_units

#: The currency all rates are quoted in; its own rate is 1 and is never stored.
RATE_CURRENCY = "TRY"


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
