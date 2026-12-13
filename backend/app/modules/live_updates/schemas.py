from pydantic import BaseModel, Field


class LiveConnection(BaseModel):
    project_url: str
    publishable_key: str = Field(description="Made for browsers; it opens no data")
    topic: str = Field(description="The signed-in user's own; don't share it")


class LiveUpdatesRead(BaseModel):
    connection: LiveConnection | None = Field(description="`null` when live updates are off")
