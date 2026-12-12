from pydantic import BaseModel, ConfigDict


class AiStatusRead(BaseModel):
    #: Whether this server has AI features at all.
    is_available: bool
    #: Whether the user turned them on. Off for everyone until they do.
    is_enabled: bool
    used_today: int
    daily_limit: int


class AiStatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    is_enabled: bool
