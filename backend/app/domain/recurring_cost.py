"""What a repeating payment costs per month and per year, whatever its schedule."""

from dataclasses import dataclass
from fractions import Fraction

from app.domain.dates import MONTHS_PER_YEAR
from app.domain.schedule import DAYS_PER_WEEK, Frequency

#: Leap days are left out: the result is an average, and people expect 12 equal months.
DAYS_PER_YEAR = 365

_PERIODS_PER_YEAR: dict[Frequency, Fraction] = {
    Frequency.DAILY: Fraction(DAYS_PER_YEAR),
    Frequency.WEEKLY: Fraction(DAYS_PER_YEAR, DAYS_PER_WEEK),
    Frequency.MONTHLY: Fraction(MONTHS_PER_YEAR),
    Frequency.YEARLY: Fraction(1),
}


@dataclass(frozen=True, slots=True)
class AverageCost:
    monthly_minor: int
    yearly_minor: int


def _round_half_up(value: Fraction) -> int:
    """Nearest whole minor unit; amounts are never negative here."""
    return int(value + Fraction(1, 2))


def average_cost(amount_minor: int, frequency: Frequency, interval: int) -> AverageCost:
    """Both are rounded from the exact value, so 12 x monthly may differ slightly from yearly."""
    yearly = amount_minor * _PERIODS_PER_YEAR[frequency] / interval
    return AverageCost(
        monthly_minor=_round_half_up(yearly / MONTHS_PER_YEAR),
        yearly_minor=_round_half_up(yearly),
    )
