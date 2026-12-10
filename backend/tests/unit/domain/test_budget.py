import pytest

from app.domain.budget import BudgetProgress, budget_progress


@pytest.mark.parametrize(
    ("amount", "carried", "spent", "expected"),
    [
        (10_000, 0, 0, BudgetProgress(10_000, 10_000, 0)),
        (10_000, 0, 2_100, BudgetProgress(10_000, 7_900, 21)),
        (10_000, 0, 7_999, BudgetProgress(10_000, 2_001, 79)),
        (10_000, 0, 8_000, BudgetProgress(10_000, 2_000, 80)),
        (10_000, 0, 10_000, BudgetProgress(10_000, 0, 100)),
        (10_000, 0, 10_001, BudgetProgress(10_000, -1, 100)),
        (10_000, 0, 15_050, BudgetProgress(10_000, -5_050, 150)),
        (10_000, 6_000, 8_000, BudgetProgress(16_000, 8_000, 50)),
        (3, 0, 1, BudgetProgress(3, 2, 33)),
    ],
)
def test_budget_progress(amount: int, carried: int, spent: int, expected: BudgetProgress) -> None:
    progress = budget_progress(amount_minor=amount, carried_over_minor=carried, spent_minor=spent)

    assert progress == expected


@pytest.mark.parametrize(
    ("amount", "carried", "spent"),
    [(0, 0, 0), (-1, 0, 0), (100, -1, 0), (100, 0, -1)],
)
def test_budget_progress_rejects_impossible_inputs(amount: int, carried: int, spent: int) -> None:
    with pytest.raises(ValueError, match=r"positive|negative"):
        budget_progress(amount_minor=amount, carried_over_minor=carried, spent_minor=spent)
