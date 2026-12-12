from datetime import date

import pytest

from app.modules.exchange_rates.service import missing_ranges

TODAY = date(2026, 1, 15)
YESTERDAY = date(2026, 1, 14)


@pytest.mark.parametrize(
    ("stored", "earliest_needed", "expected"),
    [
        (None, date(2025, 6, 16), [(date(2025, 6, 1), TODAY)]),
        (None, date(2026, 3, 1), [(date(2025, 12, 31), TODAY)]),  # only future transactions
        (None, date(1999, 1, 1), [(date(2005, 1, 1), TODAY)]),
        ((date(2025, 6, 2), YESTERDAY), date(2025, 6, 16), [(TODAY, TODAY)]),
        ((date(2025, 6, 2), TODAY), date(2025, 6, 16), []),
        # An older transaction was added since.
        ((date(2025, 6, 2), TODAY), date(2025, 1, 16), [(date(2025, 1, 1), date(2025, 6, 1))]),
        (
            (date(2025, 6, 2), YESTERDAY),
            date(2025, 1, 16),
            [(date(2025, 1, 1), date(2025, 6, 1)), (TODAY, TODAY)],
        ),
    ],
)
def test_only_asks_for_what_is_not_stored(
    stored: tuple[date, date] | None,
    earliest_needed: date,
    expected: list[tuple[date, date]],
) -> None:
    assert missing_ranges(stored, earliest_needed=earliest_needed, today=TODAY) == expected
