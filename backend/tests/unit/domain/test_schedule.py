from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest

from app.domain.schedule import (
    MAX_INTERVAL,
    Frequency,
    InvalidScheduleError,
    Schedule,
    iter_occurrences,
    next_due_after,
    next_due_from_today,
    next_due_on_or_after,
    occurrence,
    occurrences_between,
)

DAILY = Frequency.DAILY
WEEKLY = Frequency.WEEKLY
MONTHLY = Frequency.MONTHLY
YEARLY = Frequency.YEARLY


def schedule(
    frequency: Frequency, start: date, interval: int = 1, end: date | None = None
) -> Schedule:
    return Schedule(frequency=frequency, interval=interval, start_date=start, end_date=end)


class TestValidation:
    @pytest.mark.parametrize("interval", [0, -1, MAX_INTERVAL + 1])
    def test_rejects_an_interval_out_of_range(self, interval: int) -> None:
        with pytest.raises(InvalidScheduleError, match="Interval"):
            schedule(MONTHLY, date(2026, 1, 1), interval=interval)

    @pytest.mark.parametrize("interval", [1, MAX_INTERVAL])
    def test_accepts_the_interval_bounds(self, interval: int) -> None:
        assert schedule(DAILY, date(2026, 1, 1), interval=interval).interval == interval

    def test_rejects_an_end_before_the_start(self) -> None:
        with pytest.raises(InvalidScheduleError, match="end date"):
            schedule(DAILY, date(2026, 1, 2), end=date(2026, 1, 1))

    def test_allows_a_single_day_schedule(self) -> None:
        once = schedule(DAILY, date(2026, 1, 1), end=date(2026, 1, 1))

        assert occurrences_between(once, date(2025, 1, 1), date(2027, 1, 1)) == [date(2026, 1, 1)]

    def test_rejects_a_negative_occurrence_index(self) -> None:
        with pytest.raises(ValueError, match="negative"):
            occurrence(schedule(DAILY, date(2026, 1, 1)), -1)


class TestOccurrence:
    @pytest.mark.parametrize(
        ("frequency", "interval", "start", "index", "expected"),
        [
            (DAILY, 1, date(2026, 1, 1), 0, date(2026, 1, 1)),
            (DAILY, 1, date(2026, 1, 31), 1, date(2026, 2, 1)),
            (DAILY, 3, date(2026, 12, 30), 1, date(2027, 1, 2)),
            (WEEKLY, 1, date(2026, 1, 1), 2, date(2026, 1, 15)),
            (WEEKLY, 2, date(2026, 12, 24), 1, date(2027, 1, 7)),
            (MONTHLY, 1, date(2026, 1, 15), 1, date(2026, 2, 15)),
            (MONTHLY, 1, date(2026, 11, 15), 2, date(2027, 1, 15)),
            (MONTHLY, 3, date(2026, 1, 10), 4, date(2027, 1, 10)),
            (MONTHLY, 18, date(2026, 1, 10), 1, date(2027, 7, 10)),
            (YEARLY, 1, date(2026, 6, 1), 3, date(2029, 6, 1)),
            (YEARLY, 2, date(2026, 6, 1), 1, date(2028, 6, 1)),
        ],
    )
    def test_counts_from_the_start_date(
        self, frequency: Frequency, interval: int, start: date, index: int, expected: date
    ) -> None:
        assert occurrence(schedule(frequency, start, interval), index) == expected

    @pytest.mark.parametrize(
        ("start_day", "month", "expected_day"),
        [
            (31, 2, 28),  # February 2026 has 28 days
            (31, 4, 30),
            (31, 3, 31),  # back to the 31st after a short month
            (30, 2, 28),
            (30, 3, 30),
            (29, 2, 28),
            (29, 3, 29),
            (28, 2, 28),
        ],
    )
    def test_monthly_end_of_month_days_clamp_and_return(
        self, start_day: int, month: int, expected_day: int
    ) -> None:
        monthly = schedule(MONTHLY, date(2026, 1, start_day))

        assert occurrence(monthly, month - 1) == date(2026, month, expected_day)

    def test_monthly_on_the_31st_through_a_leap_year(self) -> None:
        monthly = schedule(MONTHLY, date(2028, 1, 31))

        assert occurrences_between(monthly, date(2028, 1, 1), date(2028, 6, 30)) == [
            date(2028, 1, 31),
            date(2028, 2, 29),
            date(2028, 3, 31),
            date(2028, 4, 30),
            date(2028, 5, 31),
            date(2028, 6, 30),
        ]

    @pytest.mark.parametrize(
        ("index", "expected"),
        [
            (0, date(2028, 2, 29)),
            (1, date(2029, 2, 28)),
            (3, date(2031, 2, 28)),
            (4, date(2032, 2, 29)),  # back to the 29th in the next leap year
            (72, date(2100, 2, 28)),  # 2100 is not a leap year
            (72 + 4, date(2104, 2, 29)),
        ],
    )
    def test_yearly_on_29_february(self, index: int, expected: date) -> None:
        assert occurrence(schedule(YEARLY, date(2028, 2, 29)), index) == expected

    def test_monthly_from_31_january_lands_on_29_february_in_a_leap_year(self) -> None:
        assert occurrence(schedule(MONTHLY, date(2028, 1, 31)), 1) == date(2028, 2, 29)

    @pytest.mark.parametrize("frequency", list(Frequency))
    def test_returns_none_past_the_last_representable_date(self, frequency: Frequency) -> None:
        late = schedule(frequency, date(9999, 12, 1), interval=MAX_INTERVAL)

        assert occurrence(late, 1) is None
        assert next_due_after(late, late.start_date) is None


class TestNextDueOnOrAfter:
    @pytest.mark.parametrize(
        ("frequency", "interval", "start", "day", "expected"),
        [
            # Before the start: the start date itself.
            (MONTHLY, 1, date(2026, 3, 15), date(2026, 1, 1), date(2026, 3, 15)),
            # On a due date: that date.
            (MONTHLY, 1, date(2026, 1, 15), date(2026, 4, 15), date(2026, 4, 15)),
            # Between due dates: the next one.
            (MONTHLY, 1, date(2026, 1, 15), date(2026, 4, 16), date(2026, 5, 15)),
            (MONTHLY, 2, date(2026, 1, 15), date(2026, 2, 1), date(2026, 3, 15)),
            (MONTHLY, 1, date(2026, 1, 31), date(2026, 2, 1), date(2026, 2, 28)),
            (MONTHLY, 1, date(2026, 1, 31), date(2026, 3, 1), date(2026, 3, 31)),
            (DAILY, 1, date(2026, 1, 1), date(2026, 5, 5), date(2026, 5, 5)),
            (DAILY, 10, date(2026, 1, 1), date(2026, 1, 2), date(2026, 1, 11)),
            (WEEKLY, 1, date(2026, 1, 1), date(2026, 1, 2), date(2026, 1, 8)),
            (WEEKLY, 2, date(2026, 1, 1), date(2026, 1, 15), date(2026, 1, 15)),
            (WEEKLY, 2, date(2026, 1, 1), date(2026, 1, 16), date(2026, 1, 29)),
            (YEARLY, 1, date(2026, 6, 1), date(2026, 6, 2), date(2027, 6, 1)),
            (YEARLY, 1, date(2028, 2, 29), date(2029, 1, 1), date(2029, 2, 28)),
            (YEARLY, 1, date(2028, 2, 29), date(2029, 3, 1), date(2030, 2, 28)),
            (YEARLY, 3, date(2026, 6, 1), date(2027, 1, 1), date(2029, 6, 1)),
        ],
    )
    def test_finds_the_first_due_date(
        self, frequency: Frequency, interval: int, start: date, day: date, expected: date
    ) -> None:
        assert next_due_on_or_after(schedule(frequency, start, interval), day) == expected

    def test_matches_a_brute_force_walk(self) -> None:
        """The shortcut search agrees with stepping through every occurrence."""
        cases = [
            schedule(frequency, start, interval)
            for frequency in Frequency
            for interval in (1, 2, 5)
            for start in (date(2026, 1, 31), date(2028, 2, 29), date(2026, 7, 15))
        ]
        for case in cases:
            # Enough occurrences to pass the last day checked, even for "every day".
            walked = [occurrence(case, index) for index in range(1600)]
            for offset in range(0, 1500, 7):
                day = case.start_date + timedelta(days=offset)
                expected = next(due for due in walked if due is not None and due >= day)
                assert next_due_on_or_after(case, day) == expected, (case, day)


class TestEndDate:
    def test_the_end_date_itself_is_still_due(self) -> None:
        monthly = schedule(MONTHLY, date(2026, 1, 15), end=date(2026, 3, 15))

        assert next_due_on_or_after(monthly, date(2026, 3, 1)) == date(2026, 3, 15)

    def test_nothing_is_due_after_the_end(self) -> None:
        monthly = schedule(MONTHLY, date(2026, 1, 15), end=date(2026, 3, 20))

        assert next_due_on_or_after(monthly, date(2026, 3, 16)) is None
        assert next_due_after(monthly, date(2026, 3, 15)) is None

    def test_an_end_date_between_occurrences_stops_the_range(self) -> None:
        weekly = schedule(WEEKLY, date(2026, 1, 1), end=date(2026, 1, 20))

        assert occurrences_between(weekly, date(2026, 1, 1), date(2026, 12, 31)) == [
            date(2026, 1, 1),
            date(2026, 1, 8),
            date(2026, 1, 15),
        ]


class TestNextDueAfter:
    @pytest.mark.parametrize(
        ("paid", "expected"),
        [
            (date(2026, 1, 31), date(2026, 2, 28)),
            (date(2026, 2, 28), date(2026, 3, 31)),
            (date(2026, 3, 31), date(2026, 4, 30)),
            (date(2026, 2, 10), date(2026, 2, 28)),  # paid early: still this month's date
        ],
    )
    def test_moves_past_the_paid_occurrence(self, paid: date, expected: date) -> None:
        assert next_due_after(schedule(MONTHLY, date(2026, 1, 31)), paid) == expected

    def test_returns_none_at_the_last_representable_date(self) -> None:
        assert next_due_after(schedule(DAILY, date(2026, 1, 1)), date.max) is None


class TestOccurrencesBetween:
    def test_includes_both_ends(self) -> None:
        daily = schedule(DAILY, date(2026, 1, 1))

        assert occurrences_between(daily, date(2026, 1, 5), date(2026, 1, 7)) == [
            date(2026, 1, 5),
            date(2026, 1, 6),
            date(2026, 1, 7),
        ]

    def test_starts_at_the_schedule_start(self) -> None:
        monthly = schedule(MONTHLY, date(2026, 3, 10))

        assert occurrences_between(monthly, date(2026, 1, 1), date(2026, 5, 31)) == [
            date(2026, 3, 10),
            date(2026, 4, 10),
            date(2026, 5, 10),
        ]

    def test_is_empty_when_nothing_falls_in_the_range(self) -> None:
        yearly = schedule(YEARLY, date(2026, 6, 1))

        assert occurrences_between(yearly, date(2026, 7, 1), date(2027, 5, 31)) == []
        assert occurrences_between(yearly, date(2020, 1, 1), date(2026, 5, 31)) == []

    def test_a_single_day_range(self) -> None:
        monthly = schedule(MONTHLY, date(2026, 1, 31))

        assert occurrences_between(monthly, date(2026, 2, 28), date(2026, 2, 28)) == [
            date(2026, 2, 28)
        ]

    def test_rejects_a_reversed_range(self) -> None:
        with pytest.raises(ValueError, match="range"):
            occurrences_between(
                schedule(DAILY, date(2026, 1, 1)), date(2026, 2, 1), date(2026, 1, 1)
            )

    def test_catches_up_on_missed_months(self) -> None:
        """A job that last ran in January sees every month it missed, in order."""
        monthly = schedule(MONTHLY, date(2025, 12, 31))

        assert occurrences_between(monthly, date(2026, 1, 1), date(2026, 4, 15)) == [
            date(2026, 1, 31),
            date(2026, 2, 28),
            date(2026, 3, 31),
        ]

    def test_iterates_lazily(self) -> None:
        endless = iter_occurrences(schedule(DAILY, date(2026, 1, 1)), date(2026, 1, 1), date.max)

        assert [next(endless) for _ in range(3)] == [
            date(2026, 1, 1),
            date(2026, 1, 2),
            date(2026, 1, 3),
        ]


class TestNextDueFromToday:
    def test_uses_the_users_timezone_for_today(self) -> None:
        """At 22:30 UTC on 31 Jan it is already 1 Feb in Istanbul but still 31 Jan in New York."""
        monthly = schedule(MONTHLY, date(2026, 1, 31))
        now = datetime(2026, 1, 31, 22, 30, tzinfo=UTC)

        assert next_due_from_today(monthly, ZoneInfo("America/New_York"), now) == date(2026, 1, 31)
        assert next_due_from_today(monthly, ZoneInfo("Europe/Istanbul"), now) == date(2026, 2, 28)

    def test_rejects_a_naive_now(self) -> None:
        with pytest.raises(ValueError, match="timezone-aware"):
            next_due_from_today(
                schedule(DAILY, date(2026, 1, 1)), ZoneInfo("UTC"), datetime(2026, 1, 1)
            )
