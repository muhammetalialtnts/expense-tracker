"""How much of a monthly budget is used. Pure integer arithmetic on minor units."""

from dataclasses import dataclass
from enum import StrEnum

PERCENT = 100
ALMOST_USED_PERCENT = 80


class BudgetLevel(StrEnum):
    ALMOST_USED = "almost_used"
    LIMIT_REACHED = "limit_reached"
    EXCEEDED = "exceeded"


@dataclass(frozen=True)
class BudgetProgress:
    available_minor: int
    remaining_minor: int
    percent_used: int


def budget_progress(
    *, amount_minor: int, carried_over_minor: int, spent_minor: int
) -> BudgetProgress:
    """Progress of a budget whose limit is `amount_minor` plus what last month carried over.

    `remaining_minor` goes negative when overspent. `percent_used` is a whole percent rounded
    down, so it only reaches 100 once the budget is fully used and passes it once overspent
    by at least a whole percent; use `remaining_minor < 0` to detect any overspending."""
    if amount_minor <= 0:
        raise ValueError("A budget amount must be positive")
    if carried_over_minor < 0 or spent_minor < 0:
        raise ValueError("Carried-over and spent amounts cannot be negative")
    available = amount_minor + carried_over_minor
    return BudgetProgress(
        available_minor=available,
        remaining_minor=available - spent_minor,
        percent_used=spent_minor * PERCENT // available,
    )


def budget_level(*, available_minor: int, spent_minor: int) -> BudgetLevel | None:
    """How close spending is to the limit; `None` while less than 80% is used."""
    if spent_minor > available_minor:
        return BudgetLevel.EXCEEDED
    if spent_minor == available_minor:
        return BudgetLevel.LIMIT_REACHED
    if spent_minor * PERCENT >= available_minor * ALMOST_USED_PERCENT:
        return BudgetLevel.ALMOST_USED
    return None
