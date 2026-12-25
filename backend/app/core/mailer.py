"""Sends emails over SMTP, which every mail service offers, so none is built in."""

import asyncio
import logging
import smtplib
import ssl
from dataclasses import dataclass
from email.message import EmailMessage
from email.policy import EmailPolicy
from typing import Protocol

from app.core.errors import ServiceUnavailableError

logger = logging.getLogger(__name__)

#: On this port the connection is encrypted from the start; on others it is switched over.
IMPLICIT_TLS_PORT = 465
SEND_TIMEOUT_SECONDS = 10
UNSUBSCRIBE_HEADER = "List-Unsubscribe"


class EmailFailedError(ServiceUnavailableError):
    code = "EMAIL_FAILED"


@dataclass(frozen=True)
class Email:
    to: str
    subject: str
    text: str
    html: str
    #: For the mail app's own "unsubscribe" button, which sends a POST there (RFC 8058).
    unsubscribe_url: str | None = None


class _UnbrokenLinkPolicy(EmailPolicy):
    """Keeps the unsubscribe link in one piece. Python encodes words that don't fit on a line, and
    mail apps don't recognize a link written that way."""

    def fold_binary(self, name: str, value: str) -> bytes:
        if name == UNSUBSCRIBE_HEADER:
            return f"{name}: {value}{self.linesep}".encode("ascii")
        return super().fold_binary(name, value)


class Mailer(Protocol):
    async def send(self, email: Email) -> None:
        """Hand the email to the mail service, or raise `EmailFailedError`."""


class SmtpMailer:
    def __init__(self, *, host: str, port: int, username: str, password: str, sender: str) -> None:
        self._host = host
        self._port = port
        self._username = username
        self._password = password
        self._sender = sender

    async def send(self, email: Email) -> None:
        message = EmailMessage(policy=_UnbrokenLinkPolicy())
        message["From"] = self._sender
        message["To"] = email.to
        message["Subject"] = email.subject
        if email.unsubscribe_url is not None:
            message[UNSUBSCRIBE_HEADER] = f"<{email.unsubscribe_url}>"
            message["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click"
        message.set_content(email.text)
        message.add_alternative(email.html, subtype="html")
        try:
            # smtplib blocks, so it gets a thread of its own.
            await asyncio.to_thread(self._deliver, message)
        except (OSError, smtplib.SMTPException) as exc:
            # Only the kind of error: mail servers repeat the address in their answers.
            logger.warning("Email was not sent: %s", type(exc).__name__)
            raise EmailFailedError("The email could not be sent") from exc

    def _deliver(self, message: EmailMessage) -> None:
        # The default context checks the server's certificate.
        context = ssl.create_default_context()
        if self._port == IMPLICIT_TLS_PORT:
            with smtplib.SMTP_SSL(
                self._host, self._port, timeout=SEND_TIMEOUT_SECONDS, context=context
            ) as server:
                self._log_in_and_send(server, message)
            return
        with smtplib.SMTP(self._host, self._port, timeout=SEND_TIMEOUT_SECONDS) as server:
            server.starttls(context=context)
            self._log_in_and_send(server, message)

    def _log_in_and_send(self, server: smtplib.SMTP, message: EmailMessage) -> None:
        server.login(self._username, self._password)
        server.send_message(message)
