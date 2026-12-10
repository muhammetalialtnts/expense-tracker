"""Pure helpers for statistics: reporting periods and period-over-period change."""

from dataclasses import dataclass
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal

PERCENT = 100
# Long enough for a decade of daily points, short enough to keep one response small.
MAX_PERIOD_DAYS = 3660


class InvalidPeriodError(ValueError):
    pass


@dataclass(frozen=True)
class Period:
    """An inclusive range of calendar dates."""

    start: date
    end: date

    def __post_init__(self) -> None:
        if self.start > self.end:
            raise InvalidPeriodError("date_from must not be after date_to")
        if self.days > MAX_PERIOD_DAYS:
            raise InvalidPeriodError(f"A period can span at most {MAX_PERIOD_DAYS} days")

    @property
    def days(self) -> int:
        return (self.end - self.start).days + 1

    def previous(self) -> "Period":
        """The period of the same length that ends the day before this one starts."""
        end = self.start - timedelta(days=1)
        return Period(start=end - timedelta(days=self.days - 1), end=end)


def percent_change(current: int, previous: int) -> int | None:
    """Whole-percent change from `previous` to `current`, rounded half away from zero.

    Measured against the size of `previous`, so a smaller loss reads as an increase. `None` when
    there is nothing to compare with (previous is 0), never a division by zero."""
    if previous == 0:
        return None
    change = Decimal(current - previous) * PERCENT / Decimal(abs(previous))
    return int(change.quantize(Decimal(1), rounding=ROUND_HALF_UP))
