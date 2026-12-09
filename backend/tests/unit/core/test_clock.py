from datetime import UTC, datetime, timedelta

import pytest

from app.core.clock import SystemClock
from tests.support.clock import FrozenClock


def test_system_clock_returns_aware_utc_time() -> None:
    assert SystemClock().now().tzinfo is UTC


def test_frozen_clock_only_moves_when_advanced() -> None:
    start = datetime(2026, 1, 31, 23, 59, tzinfo=UTC)
    clock = FrozenClock(start)

    assert clock.now() == start
    clock.advance(timedelta(minutes=2))
    assert clock.now() == datetime(2026, 2, 1, 0, 1, tzinfo=UTC)


def test_frozen_clock_rejects_naive_datetimes() -> None:
    with pytest.raises(ValueError, match="timezone-aware"):
        FrozenClock(datetime(2026, 1, 1))
