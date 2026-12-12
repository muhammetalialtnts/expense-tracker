"""Progress of a savings goal and what to put aside each month. Pure integer arithmetic."""

from dataclasses import dataclass
from datetime import date
from enum import StrEnum

PERCENT = 100


class MonthlyPlan(StrEnum):
    """Why a goal does or does not have a monthly amount."""

    SAVE_MONTHLY = "save_monthly"
    NO_TARGET_DATE = "no_target_date"
    REACHED = "reached"
    OVERDUE = "overdue"


@dataclass(frozen=True)
class GoalProgress:
    remaining_minor: int
    is_reached: bool
    percent_saved: int


@dataclass(frozen=True)
class MonthlySaving:
    plan: MonthlyPlan
    amount_minor: int | None


def goal_progress(*, target_minor: int, saved_minor: int) -> GoalProgress:
    """How far a goal is. `remaining_minor` never goes below zero.

    `percent_saved` is a whole percent rounded down, so it is 100 only once the target is
    reached (99.9% shows as 99)."""
    if target_minor <= 0:
        raise ValueError("A goal target must be positive")
    if saved_minor < 0:
        raise ValueError("The saved amount cannot be negative")
    is_reached = saved_minor >= target_minor
    percent = PERCENT if is_reached else saved_minor * PERCENT // target_minor
    return GoalProgress(
        remaining_minor=max(target_minor - saved_minor, 0),
        is_reached=is_reached,
        percent_saved=percent,
    )


def months_until(*, today: date, target_date: date) -> int:
    """Calendar months left to save in, counting the current month and the target's month.

    A target in this month gives 1 (all of it is due now); next month gives 2. Only whole
    months count, so the 1st and the 31st of a coming month are the same. A past day gives 0, also
    when it is in this month."""
    if target_date < today:
        return 0
    difference = (target_date.year - today.year) * 12 + target_date.month - today.month
    return difference + 1


def monthly_saving(*, remaining_minor: int, today: date, target_date: date | None) -> MonthlySaving:
    """The amount to save in each remaining month so the goal is reached by `target_date`.

    The amount is `remaining_minor` split over `months_until`, rounded up: rounding down would
    leave the goal a few cents short. A reached goal needs nothing, and a goal whose date has
    passed is overdue and gets no amount rather than a misleading one."""
    if remaining_minor < 0:
        raise ValueError("The remaining amount cannot be negative")
    if remaining_minor == 0:
        return MonthlySaving(MonthlyPlan.REACHED, None)
    if target_date is None:
        return MonthlySaving(MonthlyPlan.NO_TARGET_DATE, None)
    months = months_until(today=today, target_date=target_date)
    if months == 0:
        return MonthlySaving(MonthlyPlan.OVERDUE, None)
    return MonthlySaving(MonthlyPlan.SAVE_MONTHLY, -(-remaining_minor // months))
