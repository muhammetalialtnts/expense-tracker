"""Against a stand-in for smtplib; no test talks to a mail server."""

import logging
import smtplib
from dataclasses import replace
from email.generator import BytesGenerator
from email.message import EmailMessage
from io import BytesIO
from typing import Any, Self

import pytest

from app.core.config import Environment, Settings
from app.core.mailer import Email, EmailFailedError, SmtpMailer
from app.main import create_app

EMAIL = Email(to="ada@example.com", subject="Merhaba", text="Düz", html="<p>Süslü</p>")


class FakeServer:
    """Records what is done to it, in order."""

    steps: list[str]
    message: EmailMessage
    failure: Exception | None = None

    def __init__(self, host: str, port: int, **_: Any) -> None:
        type(self).steps = [f"{type(self).__name__} {host}:{port}"]

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *_: object) -> None:
        self.steps.append("quit")

    def starttls(self, *, context: object) -> None:
        self.steps.append("starttls")

    def login(self, username: str, password: str) -> None:
        self.steps.append(f"login {username}")
        if self.failure:
            raise self.failure

    def send_message(self, message: EmailMessage) -> None:
        self.steps.append("send")
        type(self).message = message


class FakeTlsServer(FakeServer):
    pass


@pytest.fixture(autouse=True)
def _no_real_servers(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(smtplib, "SMTP", FakeServer)
    monkeypatch.setattr(smtplib, "SMTP_SSL", FakeTlsServer)
    monkeypatch.setattr(FakeServer, "failure", None)


def make_mailer(port: int = 587) -> SmtpMailer:
    return SmtpMailer(
        host="mail.example.com",
        port=port,
        username="user",
        password="not-a-real-password",
        sender="Hesapça <bildirim@example.com>",
    )


async def test_encrypts_before_logging_in() -> None:
    await make_mailer().send(EMAIL)

    assert FakeServer.steps == [
        "FakeServer mail.example.com:587",
        "starttls",
        "login user",
        "send",
        "quit",
    ]


async def test_uses_an_encrypted_connection_from_the_start_on_465() -> None:
    await make_mailer(465).send(EMAIL)

    assert FakeTlsServer.steps == [
        "FakeTlsServer mail.example.com:465",
        "login user",
        "send",
        "quit",
    ]


async def test_the_message_has_both_versions() -> None:
    await make_mailer().send(EMAIL)

    message = FakeServer.message
    assert (message["To"], message["Subject"]) == ("ada@example.com", "Merhaba")
    assert message["From"] == "Hesapça <bildirim@example.com>"
    text, html = message.iter_parts()
    assert text.get_content() == "Düz\n"
    assert html.get_content() == "<p>Süslü</p>\n"


async def test_the_unsubscribe_link_is_sent_in_one_piece() -> None:
    url = f"https://app.example.com/api/v1/email-settings/unsubscribe/{'aB-_' * 11}"

    await make_mailer().send(replace(EMAIL, unsubscribe_url=url))

    # Written the way smtplib does it.
    sent = BytesIO()
    BytesGenerator(sent).flatten(FakeServer.message, linesep="\r\n")
    lines = sent.getvalue().split(b"\r\n")
    assert f"List-Unsubscribe: <{url}>".encode() in lines
    assert b"List-Unsubscribe-Post: List-Unsubscribe=One-Click" in lines


@pytest.mark.parametrize(
    "failure",
    [TimeoutError(), smtplib.SMTPRecipientsRefused({"ada@example.com": (550, b"unknown")})],
)
async def test_a_failure_is_reported_without_the_address(
    failure: Exception, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    monkeypatch.setattr(FakeServer, "failure", failure)

    with caplog.at_level(logging.WARNING), pytest.raises(EmailFailedError):
        await make_mailer().send(EMAIL)

    assert "Email was not sent" in caplog.text
    assert "ada@example.com" not in caplog.text


@pytest.mark.parametrize(
    ("missing", "is_on"), [(None, True), ("smtp_host", False), ("smtp_password", False)]
)
def test_is_on_only_with_every_setting(missing: str | None, is_on: bool) -> None:
    values: dict[str, Any] = {
        "smtp_host": "mail.example.com",
        "smtp_username": "user",
        "smtp_password": "not-a-real-password",
        "email_from": "bildirim@example.com",
    }
    if missing:
        values[missing] = ""
    settings = Settings(
        environment=Environment.TEST,
        database_url="postgresql://nobody@localhost/none",  # type: ignore[arg-type]
        **values,
    )

    assert (create_app(settings).state.mailer is not None) is is_on
