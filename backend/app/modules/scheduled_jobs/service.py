"""Runs the timed jobs once, for hosts where the API has no timer of its own."""

import logging
from collections.abc import Awaitable, Callable, Mapping

from app.core.errors import ServiceUnavailableError

logger = logging.getLogger(__name__)

type Job = Callable[[], Awaitable[object]]


async def run_jobs(jobs: Mapping[str, Job]) -> list[str]:
    """Run every job, one after the other, and return their names. If one fails the others still
    run; the error at the end makes the failure show up in the host's list of runs."""
    failed: list[str] = []
    for name, job in jobs.items():
        try:
            await job()
        except Exception:
            logger.exception("The scheduled job %s failed", name)
            failed.append(name)
    if failed:
        raise ServiceUnavailableError(f"Failed: {', '.join(failed)}")
    return list(jobs)
