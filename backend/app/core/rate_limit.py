"""In-memory sliding-window rate limiter.

State lives in the API process, so limits are per process. That is fine for a single instance;
running several workers or replicas needs a shared store (e.g. Redis) instead.
"""

import math
from collections import deque
from datetime import datetime, timedelta

from app.core.errors import TooManyRequestsError


class RateLimiter:
    def __init__(self, *, max_attempts: int, window: timedelta) -> None:
        if max_attempts < 1:
            raise ValueError("max_attempts must be at least 1")
        self._max_attempts = max_attempts
        self._window = window
        self._attempts: dict[str, deque[datetime]] = {}

    def hit(self, key: str, now: datetime) -> None:
        """Record an attempt for `key`, or raise TooManyRequestsError if over the limit."""
        attempts = self._attempts.setdefault(key, deque())
        window_start = now - self._window
        while attempts and attempts[0] <= window_start:
            attempts.popleft()

        if len(attempts) >= self._max_attempts:
            retry_after = attempts[0] + self._window - now
            seconds = max(1, math.ceil(retry_after.total_seconds()))
            raise TooManyRequestsError(
                "Too many attempts, please try again later",
                headers={"Retry-After": str(seconds)},
            )
        attempts.append(now)
