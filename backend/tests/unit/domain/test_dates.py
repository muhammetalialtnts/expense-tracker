from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo

import pytest

from app.domain.dates import (
    InvalidTimezoneError,
    month_bounds_utc,
    month_end,
    month_start,
    next_month_start,
    parse_timezone,
    today_in,
)

ISTANBUL = ZoneInfo("Europe/Istanbul")
NEW_YORK = ZoneInfo("America/New_York")
SYDNEY = ZoneInfo("Australia/Sydney")
LORD_HOWE = ZoneInfo("Australia/Lord_Howe")  # DST shift of only 30 minutes


class TestParseTimezone:
    @pytest.mark.parametrize("name", ["Europe/Istanbul", "America/New_York", "UTC"])
    def test_accepts_iana_names(self, name: str) -> None:
        assert parse_timezone(name).key == name

    @pytest.mark.parametrize(
        "name", ["", "Mars/Olympus", "GMT+3", "../etc/passwd", "europe/istanbul"]
    )
    def test_rejects_unknown_names(self, name: str) -> None:
        with pytest.raises(InvalidTimezoneError):
            parse_timezone(name)


class TestTodayIn:
    def test_late_evening_utc_is_already_tomorrow_in_istanbul(self) -> None:
        now = datetime(2026, 1, 31, 22, 30, tzinfo=UTC)

        assert today_in(ISTANBUL, now) == date(2026, 2, 1)
        assert today_in(NEW_YORK, now) == date(2026, 1, 31)

    def test_early_morning_utc_is_still_yesterday_in_new_york(self) -> None:
        now = datetime(2026, 3, 1, 3, 0, tzinfo=UTC)

        assert today_in(NEW_YORK, now) == date(2026, 2, 28)

    def test_requires_an_aware_datetime(self) -> None:
        with pytest.raises(ValueError, match="timezone-aware"):
            today_in(ISTANBUL, datetime(2026, 1, 1, 12, 0))


class TestMonthEdges:
    @pytest.mark.parametrize(
        ("day", "start", "end", "following"),
        [
            (date(2026, 1, 15), date(2026, 1, 1), date(2026, 1, 31), date(2026, 2, 1)),
            (date(2026, 2, 10), date(2026, 2, 1), date(2026, 2, 28), date(2026, 3, 1)),
            (date(2028, 2, 10), date(2028, 2, 1), date(2028, 2, 29), date(2028, 3, 1)),
            (date(2100, 2, 1), date(2100, 2, 1), date(2100, 2, 28), date(2100, 3, 1)),
            (date(2026, 4, 30), date(2026, 4, 1), date(2026, 4, 30), date(2026, 5, 1)),
            (date(2026, 12, 31), date(2026, 12, 1), date(2026, 12, 31), date(2027, 1, 1)),
        ],
    )
    def test_start_end_and_next(self, day: date, start: date, end: date, following: date) -> None:
        assert month_start(day) == start
        assert month_end(day) == end
        assert next_month_start(day) == following


class TestMonthBoundsUtc:
    def test_fixed_offset_zone(self) -> None:
        start, end = month_bounds_utc(2026, 1, ISTANBUL)

        assert start == datetime(2025, 12, 31, 21, 0, tzinfo=UTC)
        assert end == datetime(2026, 1, 31, 21, 0, tzinfo=UTC)

    def test_month_containing_spring_forward_in_new_york(self) -> None:
        # March 2026 starts on EST (UTC-5) and ends on EDT (UTC-4).
        start, end = month_bounds_utc(2026, 3, NEW_YORK)

        assert start == datetime(2026, 3, 1, 5, 0, tzinfo=UTC)
        assert end == datetime(2026, 4, 1, 4, 0, tzinfo=UTC)
        assert (end - start).total_seconds() == (31 * 24 - 1) * 3600

    def test_month_containing_fall_back_in_new_york(self) -> None:
        start, end = month_bounds_utc(2026, 11, NEW_YORK)

        assert start == datetime(2026, 11, 1, 4, 0, tzinfo=UTC)
        assert end == datetime(2026, 12, 1, 5, 0, tzinfo=UTC)

    def test_southern_hemisphere_dst(self) -> None:
        # Sydney leaves DST in April (UTC+11 -> UTC+10).
        start, end = month_bounds_utc(2026, 4, SYDNEY)

        assert start == datetime(2026, 3, 31, 13, 0, tzinfo=UTC)
        assert end == datetime(2026, 4, 30, 14, 0, tzinfo=UTC)

    def test_half_hour_dst_shift(self) -> None:
        # Lord Howe Island: UTC+11 in summer, UTC+10:30 in winter.
        start, end = month_bounds_utc(2026, 4, LORD_HOWE)

        assert start == datetime(2026, 3, 31, 13, 0, tzinfo=UTC)
        assert end == datetime(2026, 4, 30, 13, 30, tzinfo=UTC)

    def test_december_rolls_into_next_year(self) -> None:
        start, end = month_bounds_utc(2026, 12, ZoneInfo("UTC"))

        assert start == datetime(2026, 12, 1, tzinfo=UTC)
        assert end == datetime(2027, 1, 1, tzinfo=UTC)

    @pytest.mark.parametrize("month", [0, 13, -1])
    def test_rejects_invalid_month(self, month: int) -> None:
        with pytest.raises(ValueError, match="Month must be"):
            month_bounds_utc(2026, month, ISTANBUL)
