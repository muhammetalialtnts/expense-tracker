from datetime import date

import pytest

from app.domain.savings_goal import (
    MonthlyPlan,
    MonthlySaving,
    goal_progress,
    monthly_saving,
    months_until,
)

TODAY = date(2026, 1, 15)


@pytest.mark.parametrize(
    ("saved", "remaining", "is_reached", "percent"),
    [
        (0, 1_000, False, 0),
        (1, 999, False, 0),
        (333, 667, False, 33),
        (999, 1, False, 99),  # 99.9% must not read as 100
        (1_000, 0, True, 100),
        (1_500, 0, True, 100),
    ],
)
def test_goal_progress(saved: int, remaining: int, is_reached: bool, percent: int) -> None:
    progress = goal_progress(target_minor=1_000, saved_minor=saved)

    assert (progress.remaining_minor, progress.is_reached, progress.percent_saved) == (
        remaining,
        is_reached,
        percent,
    )


@pytest.mark.parametrize(("target", "saved"), [(0, 0), (-5, 0), (100, -1)])
def test_goal_progress_rejects_invalid_amounts(target: int, saved: int) -> None:
    with pytest.raises(ValueError, match=r"must be positive|cannot be negative"):
        goal_progress(target_minor=target, saved_minor=saved)


@pytest.mark.parametrize(
    ("target_date", "months"),
    [
        (date(2026, 1, 15), 1),
        (date(2026, 1, 31), 1),  # later this month: the whole amount is due this month
        (date(2026, 1, 14), 0),  # passed, although this month is not over yet
        (date(2026, 2, 1), 2),
        (date(2026, 12, 31), 12),
        (date(2027, 1, 1), 13),
        (date(2025, 12, 31), 0),
        (date(2020, 6, 1), 0),
    ],
)
def test_months_until_counts_calendar_months_inclusively(target_date: date, months: int) -> None:
    assert months_until(today=TODAY, target_date=target_date) == months


@pytest.mark.parametrize(
    ("remaining", "target_date", "plan", "amount"),
    [
        (1_000, date(2026, 1, 20), MonthlyPlan.SAVE_MONTHLY, 1_000),  # this month
        (1_000, date(2026, 4, 1), MonthlyPlan.SAVE_MONTHLY, 250),  # 4 months
        (1_000, date(2026, 3, 1), MonthlyPlan.SAVE_MONTHLY, 334),  # 3 months: rounded up
        (1, date(2027, 1, 1), MonthlyPlan.SAVE_MONTHLY, 1),  # never rounds down to 0
        (1_000, date(2026, 1, 14), MonthlyPlan.OVERDUE, None),  # yesterday
        (1_000, date(2025, 12, 31), MonthlyPlan.OVERDUE, None),
        (1_000, None, MonthlyPlan.NO_TARGET_DATE, None),
        (0, date(2026, 6, 1), MonthlyPlan.REACHED, None),
        (0, date(2020, 1, 1), MonthlyPlan.REACHED, None),  # reached wins over overdue
        (0, None, MonthlyPlan.REACHED, None),
    ],
)
def test_monthly_saving(
    remaining: int, target_date: date | None, plan: MonthlyPlan, amount: int | None
) -> None:
    result = monthly_saving(remaining_minor=remaining, today=TODAY, target_date=target_date)

    assert result == MonthlySaving(plan, amount)


def test_rounded_monthly_amounts_always_reach_the_goal() -> None:
    for remaining in range(1, 200):
        for months in range(1, 8):
            target = date(2026, months, 1)
            result = monthly_saving(
                remaining_minor=remaining, today=date(2026, 1, 1), target_date=target
            )
            assert result.amount_minor is not None
            assert result.amount_minor * months >= remaining
            assert (result.amount_minor - 1) * months < remaining


def test_monthly_saving_rejects_negative_remaining() -> None:
    with pytest.raises(ValueError, match="cannot be negative"):
        monthly_saving(remaining_minor=-1, today=TODAY, target_date=None)
