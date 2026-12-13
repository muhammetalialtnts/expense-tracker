from pydantic import BaseModel


class ScheduledJobsRead(BaseModel):
    """The jobs that ran, in order."""

    ran: list[str]
