"""Only the host's scheduler may run the jobs: it sends the secret it shares with the API."""

import secrets
from typing import Annotated

from fastapi import Header

from app.core.config import SettingsDep
from app.core.errors import UnauthorizedError


def require_cron_secret(
    settings: SettingsDep, authorization: Annotated[str | None, Header()] = None
) -> None:
    secret = settings.cron_secret.get_secret_value() if settings.cron_secret else ""
    expected = f"Bearer {secret}".encode()
    # Without a secret nobody may call this, not even with an empty one.
    if not secret or not secrets.compare_digest((authorization or "").encode(), expected):
        raise UnauthorizedError("Not allowed to run the scheduled jobs")
