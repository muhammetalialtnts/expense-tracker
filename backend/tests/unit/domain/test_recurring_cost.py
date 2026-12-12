import pytest

from app.domain.recurring_cost import AverageCost, average_cost
from app.domain.schedule import Frequency


@pytest.mark.parametrize(
    ("amount", "frequency", "interval", "monthly", "yearly"),
    [
        (11_500, Frequency.MONTHLY, 1, 11_500, 138_000),
        (30_000, Frequency.MONTHLY, 3, 10_000, 120_000),
        (120_000, Frequency.YEARLY, 1, 10_000, 120_000),
        # 449900 / 12 = 37491.67
        (449_900, Frequency.YEARLY, 1, 37_492, 449_900),
        (100_000, Frequency.YEARLY, 2, 4_167, 50_000),
        # 365 / 7 weeks a year, not 52.
        (700, Frequency.WEEKLY, 1, 3_042, 36_500),
        (700, Frequency.WEEKLY, 2, 1_521, 18_250),
        (100, Frequency.DAILY, 1, 3_042, 36_500),
        # Exactly half a minor unit rounds up.
        (6, Frequency.YEARLY, 1, 1, 6),
        (1, Frequency.YEARLY, 1, 0, 1),
    ],
)
def test_average_cost(
    amount: int, frequency: Frequency, interval: int, monthly: int, yearly: int
) -> None:
    assert average_cost(amount, frequency, interval) == AverageCost(monthly, yearly)
