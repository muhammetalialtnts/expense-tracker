"""A stand-in for the mail service: no test ever sends an email."""

import re

from app.core.mailer import Email, EmailFailedError


class FakeMailer:
    def __init__(self) -> None:
        self.sent: list[Email] = []
        self.is_broken = False

    async def send(self, email: Email) -> None:
        if self.is_broken:
            raise EmailFailedError("The email could not be sent")
        self.sent.append(email)

    def last_token(self, page: str) -> str:
        """The token in the last email's link to `/email/<page>`."""
        found = re.search(rf"/email/{page}#(\S+)", self.sent[-1].text)
        assert found is not None
        return found.group(1)
