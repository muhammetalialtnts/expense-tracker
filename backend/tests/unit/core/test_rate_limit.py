from datetime import UTC, datetime, timedelta

import pytest

from app.core.errors import TooManyRequestsError
from app.core.rate_limit import RateLimiter

START = datetime(2026, 1, 1, tzinfo=UTC)
WINDOW = timedelta(seconds=60)


def test_allows_up_to_the_limit_then_rejects() -> None:
    limiter = RateLimiter(max_attempts=3, window=WINDOW)
    for second in range(3):
        limiter.hit("ip", START + timedelta(seconds=second))

    with pytest.raises(TooManyRequestsError) as exc_info:
        limiter.hit("ip", START + timedelta(seconds=10))

    # The oldest attempt (t=0) leaves the window at t=60.
    assert exc_info.value.headers == {"Retry-After": "50"}


def test_window_slides() -> None:
    limiter = RateLimiter(max_attempts=2, window=WINDOW)
    limiter.hit("ip", START)
    limiter.hit("ip", START + timedelta(seconds=30))

    limiter.hit("ip", START + WINDOW)  # the first attempt has expired

    with pytest.raises(TooManyRequestsError):
        limiter.hit("ip", START + WINDOW + timedelta(seconds=1))


def test_rejected_attempts_do_not_extend_the_block() -> None:
    limiter = RateLimiter(max_attempts=1, window=WINDOW)
    limiter.hit("ip", START)
    for second in range(1, 60):
        with pytest.raises(TooManyRequestsError):
            limiter.hit("ip", START + timedelta(seconds=second))

    limiter.hit("ip", START + WINDOW)


def test_keys_are_independent() -> None:
    limiter = RateLimiter(max_attempts=1, window=WINDOW)
    limiter.hit("a", START)

    limiter.hit("b", START)


def test_rejects_non_positive_limit() -> None:
    with pytest.raises(ValueError, match="at least 1"):
        RateLimiter(max_attempts=0, window=WINDOW)
