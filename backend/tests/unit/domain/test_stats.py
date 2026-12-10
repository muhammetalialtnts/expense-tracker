from datetime import date

import pytest

from app.domain.stats import MAX_PERIOD_DAYS, InvalidPeriodError, Period, percent_change


class TestPeriod:
    @pytest.mark.parametrize(
        ("start", "end", "previous"),
        [
            (date(2026, 1, 1), date(2026, 1, 31), Period(date(2025, 12, 1), date(2025, 12, 31))),
            (date(2026, 3, 1), date(2026, 3, 31), Period(date(2026, 1, 29), date(2026, 2, 28))),
            (date(2026, 1, 15), date(2026, 1, 15), Period(date(2026, 1, 14), date(2026, 1, 14))),
            (date(2024, 3, 1), date(2024, 3, 7), Period(date(2024, 2, 23), date(2024, 2, 29))),
        ],
    )
    def test_previous_has_the_same_length_and_ends_the_day_before(
        self, start: date, end: date, previous: Period
    ) -> None:
        period = Period(start, end)

        assert period.previous() == previous
        assert previous.days == period.days

    def test_rejects_a_start_after_the_end(self) -> None:
        with pytest.raises(InvalidPeriodError, match="after"):
            Period(date(2026, 1, 2), date(2026, 1, 1))

    def test_limits_the_length(self) -> None:
        start = date(2020, 1, 1)
        longest = Period(start, date.fromordinal(start.toordinal() + MAX_PERIOD_DAYS - 1))

        assert longest.days == MAX_PERIOD_DAYS
        with pytest.raises(InvalidPeriodError, match="at most"):
            Period(start, date.fromordinal(start.toordinal() + MAX_PERIOD_DAYS))


@pytest.mark.parametrize(
    ("current", "previous", "expected"),
    [
        (110, 100, 10),
        (90, 100, -10),
        (100, 100, 0),
        (0, 100, -100),
        (325_000, 300_000, 8),  # 8.33
        (1, 200, -100),  # -99.5 rounds away from zero
        (3, 200, -99),  # -98.5 rounds away from zero
        (-50, -100, 50),  # a smaller loss is an increase
        (-150, -100, -50),
        (100, 0, None),
        (0, 0, None),
    ],
)
def test_percent_change(current: int, previous: int, expected: int | None) -> None:
    assert percent_change(current, previous) == expected
