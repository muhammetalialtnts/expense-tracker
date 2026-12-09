"""Calendar helpers that respect the user's IANA timezone.

Timestamps are stored in UTC; "today" and month boundaries depend on where the user lives, so
an expense at 23:30 on 31 January in Istanbul belongs to January even though it is already
1 February in some other zones.
"""

import calendar
from datetime import UTC, date, datetime, timedelta
from functools import lru_cache
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError, available_timezones

MONTHS_PER_YEAR = 12


class InvalidTimezoneError(ValueError):
    def __init__(self, name: str) -> None:
        super().__init__(f"Unknown timezone: {name!r}")
        self.name = name


@lru_cache(maxsize=1)
def _known_timezones() -> frozenset[str]:
    return frozenset(available_timezones())


def parse_timezone(name: str) -> ZoneInfo:
    """Return the ZoneInfo for an exact IANA name such as ``"Europe/Istanbul"``.

    Names are checked against the IANA list first: a bare ZoneInfo lookup is case-insensitive on
    Windows, which would accept names that fail on Linux."""
    if name not in _known_timezones():
        raise InvalidTimezoneError(name)
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError) as exc:
        raise InvalidTimezoneError(name) from exc


def _require_aware(moment: datetime) -> None:
    if moment.tzinfo is None or moment.utcoffset() is None:
        raise ValueError("Expected a timezone-aware datetime")


def today_in(timezone: ZoneInfo, now: datetime) -> date:
    """The calendar date in `timezone` at the instant `now` (pass `clock.now()`)."""
    _require_aware(now)
    return now.astimezone(timezone).date()


def month_start(day: date) -> date:
    return day.replace(day=1)


def month_end(day: date) -> date:
    """Last calendar day of the month containing `day`."""
    last_day = calendar.monthrange(day.year, day.month)[1]
    return day.replace(day=last_day)


def next_month_start(day: date) -> date:
    return month_end(day) + timedelta(days=1)


def month_bounds_utc(year: int, month: int, timezone: ZoneInfo) -> tuple[datetime, datetime]:
    """UTC instants for the local month: ``start`` inclusive, ``end`` exclusive.

    Use these to filter `timestamptz` columns; they shift correctly across DST changes."""
    if not 1 <= month <= MONTHS_PER_YEAR:
        raise ValueError(f"Month must be 1-12, got {month}")
    first = date(year, month, 1)
    start = _local_midnight_utc(first, timezone)
    end = _local_midnight_utc(next_month_start(first), timezone)
    return start, end


def _local_midnight_utc(day: date, timezone: ZoneInfo) -> datetime:
    local_midnight = datetime(day.year, day.month, day.day, tzinfo=timezone)
    return local_midnight.astimezone(UTC)
