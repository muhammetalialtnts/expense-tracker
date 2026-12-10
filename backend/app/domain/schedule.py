"""When a recurring payment falls due. Pure date arithmetic: no I/O, no clock.

Every occurrence is computed from the start date (the n-th one is ``start + n * interval``), never
from the previous occurrence. That way a payment that starts on the 31st falls on 28/29 February
(the last day of the month) and is back on 31 March, instead of drifting to the 28th for good.
The same rule moves a yearly 29 February to 28 February outside leap years.
"""

import calendar
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import MAXYEAR, date, datetime, timedelta
from enum import StrEnum
from zoneinfo import ZoneInfo

from app.domain.dates import MONTHS_PER_YEAR, today_in

DAYS_PER_WEEK = 7
#: Upper bound for "every N": enough for any real schedule ("every 52 weeks"), small enough that
#: no occurrence index can overflow the calendar before `date.max`.
MAX_INTERVAL = 366


class Frequency(StrEnum):
    DAILY = "daily"
    WEEKLY = "weekly"
    MONTHLY = "monthly"
    YEARLY = "yearly"


class InvalidScheduleError(ValueError):
    pass


@dataclass(frozen=True, slots=True)
class Schedule:
    """Every `interval` days/weeks/months/years from `start_date`, until `end_date` (inclusive)."""

    frequency: Frequency
    interval: int
    start_date: date
    end_date: date | None = None

    def __post_init__(self) -> None:
        if not 1 <= self.interval <= MAX_INTERVAL:
            raise InvalidScheduleError(f"Interval must be 1-{MAX_INTERVAL}, got {self.interval}")
        if self.end_date is not None and self.end_date < self.start_date:
            raise InvalidScheduleError("The end date must not be before the start date")


def _add_months(start: date, months: int) -> date | None:
    """`start` moved by `months`, clamped to the month's last day; `None` past `date.max`."""
    month_index = start.month - 1 + months
    year = start.year + month_index // MONTHS_PER_YEAR
    if year > MAXYEAR:
        return None
    month = month_index % MONTHS_PER_YEAR + 1
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, min(start.day, last_day))


def _months_per_step(schedule: Schedule) -> int:
    per_period = MONTHS_PER_YEAR if schedule.frequency is Frequency.YEARLY else 1
    return per_period * schedule.interval


def _days_per_step(schedule: Schedule) -> int:
    per_period = DAYS_PER_WEEK if schedule.frequency is Frequency.WEEKLY else 1
    return per_period * schedule.interval


def _is_day_based(schedule: Schedule) -> bool:
    return schedule.frequency in (Frequency.DAILY, Frequency.WEEKLY)


def occurrence(schedule: Schedule, index: int) -> date | None:
    """The `index`-th due date (0 is the start date), ignoring the end date.

    `None` if it would fall after `date.max`."""
    if index < 0:
        raise ValueError(f"Occurrence index must not be negative, got {index}")
    if _is_day_based(schedule):
        try:
            return schedule.start_date + timedelta(days=index * _days_per_step(schedule))
        except OverflowError:
            return None
    return _add_months(schedule.start_date, index * _months_per_step(schedule))


def _first_index_on_or_after(schedule: Schedule, day: date) -> int:
    """Smallest occurrence index whose date is on or after `day`."""
    start = schedule.start_date
    if day <= start:
        return 0
    if _is_day_based(schedule):
        step = _days_per_step(schedule)
        return -(-(day - start).days // step)  # ceiling division
    # Whole months between the two dates; clamping can only make an occurrence earlier, so this
    # estimate is never past the answer and at most one step short of it.
    months = (day.year - start.year) * MONTHS_PER_YEAR + day.month - start.month
    index = max(0, months // _months_per_step(schedule))
    while (candidate := occurrence(schedule, index)) is not None and candidate < day:
        index += 1
    return index


def _within_end(schedule: Schedule, day: date | None) -> date | None:
    if day is None or (schedule.end_date is not None and day > schedule.end_date):
        return None
    return day


def next_due_on_or_after(schedule: Schedule, day: date) -> date | None:
    """The first due date on or after `day`, or `None` once the schedule has ended."""
    return _within_end(schedule, occurrence(schedule, _first_index_on_or_after(schedule, day)))


def next_due_after(schedule: Schedule, day: date) -> date | None:
    """The first due date strictly after `day`: where a schedule moves once `day` is paid."""
    if day >= date.max:
        return None
    return next_due_on_or_after(schedule, day + timedelta(days=1))


def next_due_from_today(schedule: Schedule, timezone: ZoneInfo, now: datetime) -> date | None:
    """The next due date counting from today in the user's `timezone` (pass `clock.now()`)."""
    return next_due_on_or_after(schedule, today_in(timezone, now))


def iter_occurrences(schedule: Schedule, start: date, end: date) -> Iterator[date]:
    """Due dates from `start` to `end`, both inclusive, in order (also stops at the end date)."""
    index = _first_index_on_or_after(schedule, start)
    while (day := _within_end(schedule, occurrence(schedule, index))) is not None and day <= end:
        yield day
        index += 1


def occurrences_between(schedule: Schedule, start: date, end: date) -> list[date]:
    """All due dates from `start` to `end`, both inclusive."""
    if end < start:
        raise ValueError("The range end must not be before its start")
    return list(iter_occurrences(schedule, start, end))
