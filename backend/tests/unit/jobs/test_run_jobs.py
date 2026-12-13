import pytest

from app.core.errors import ServiceUnavailableError
from app.modules.scheduled_jobs.service import run_jobs


async def test_a_failing_job_does_not_stop_the_others_but_is_reported() -> None:
    ran: list[str] = []

    async def broken() -> None:
        raise RuntimeError("no connection")

    async def fine() -> None:
        ran.append("second")

    with pytest.raises(ServiceUnavailableError, match="first"):
        await run_jobs({"first": broken, "second": fine})

    assert ran == ["second"]
