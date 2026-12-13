"""Rate limit for invite lookups, so tokens can't be guessed by trying many."""

from fastapi import Request

from app.core.clock import ClockDep
from app.core.rate_limit import RateLimiter
from app.modules.auth.dependencies import CurrentUser


async def limit_invite_attempts(request: Request, clock: ClockDep, user: CurrentUser) -> None:
    """Count a preview or accept attempt for the signed-in user; 429 once over the limit."""
    limiter: RateLimiter = request.app.state.invite_rate_limiter
    await limiter.hit(request.app.state.session_factory, str(user.id), clock.now())
