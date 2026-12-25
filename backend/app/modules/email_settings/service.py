"""Turning notifications by email on and off. Nothing is sent to an address nobody confirmed,
except the email that asks for it."""

from dataclasses import dataclass
from datetime import timedelta

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.clock import Clock
from app.core.mailer import Mailer
from app.core.rate_limit import RateLimiter
from app.core.security import generate_session_token, hash_session_token
from app.domain.localization import Language
from app.models import EmailSettings, User
from app.modules.ai.errors import AiDisabledError
from app.modules.email_settings import repository
from app.modules.email_settings.errors import (
    ConfirmationInvalidError,
    ConfirmationNotNeededError,
    EmailUnavailableError,
    UnsubscribeLinkInvalidError,
)
from app.modules.email_settings.schemas import EmailSettingsRead, EmailSettingsUpdate
from app.modules.email_settings.texts import confirmation_email

CONFIRMATION_TTL = timedelta(hours=24)


@dataclass(frozen=True)
class ConfirmationSender:
    """What it takes to send a confirmation. `mailer` is `None` on a server without email."""

    mailer: Mailer | None
    limiter: RateLimiter
    session_factory: async_sessionmaker[AsyncSession]
    clock: Clock
    origin: str

    async def send(self, user: User, settings: EmailSettings) -> None:
        """Send a new link, which replaces the previous one."""
        if self.mailer is None:
            raise EmailUnavailableError
        now = self.clock.now()
        # Per person: they must not be able to flood an address that may not be theirs.
        await self.limiter.hit(self.session_factory, str(user.id), now)
        token = generate_session_token()
        settings.confirm_token_hash = hash_session_token(token)
        settings.confirm_expires_at = now + CONFIRMATION_TTL
        await self.mailer.send(
            confirmation_email(
                to=user.email,
                language=Language(settings.language),
                origin=self.origin,
                confirm_token=token,
                unsubscribe_token=settings.unsubscribe_token,
            )
        )


async def get_status(session: AsyncSession, user: User, *, is_available: bool) -> EmailSettingsRead:
    settings = await repository.get_settings_of(session, user.id)
    return EmailSettingsRead(
        is_available=is_available,
        is_enabled=settings is not None and settings.is_enabled,
        is_confirmed=settings is not None and settings.is_confirmed,
        has_ai_explanations=settings is not None and settings.has_ai_explanations,
    )


async def update_settings(
    session: AsyncSession, user: User, data: EmailSettingsUpdate, sender: ConfirmationSender
) -> None:
    """Turning it off always works, also when the server can no longer send emails."""
    settings = await repository.get_settings_of(session, user.id)
    if not data.is_enabled:
        if settings is not None:
            _turn_off(settings)
            await session.flush()
        return
    if sender.mailer is None:
        raise EmailUnavailableError
    if data.has_ai_explanations and not user.has_ai_enabled:
        raise AiDisabledError
    if settings is None:
        settings = EmailSettings(user_id=user.id, language=data.language)
        session.add(settings)
    was_enabled = settings.is_enabled
    settings.language = data.language
    if data.has_ai_explanations is not None:
        settings.has_ai_explanations = data.has_ai_explanations
    if not was_enabled:
        settings.enabled_at = sender.clock.now()
    # Creates the unsubscribe token, which the email needs.
    await session.flush()
    if not was_enabled and not settings.is_confirmed:
        await sender.send(user, settings)
        await session.flush()


def _turn_off(settings: EmailSettings) -> None:
    settings.enabled_at = None
    settings.has_ai_explanations = False


async def resend_confirmation(
    session: AsyncSession, user: User, sender: ConfirmationSender
) -> None:
    settings = await repository.get_settings_of(session, user.id)
    if settings is None or not settings.is_enabled or settings.is_confirmed:
        raise ConfirmationNotNeededError
    await sender.send(user, settings)
    await session.flush()


async def confirm(session: AsyncSession, token: str, clock: Clock) -> None:
    """Opening the link again later is fine: the address stays confirmed."""
    settings = await repository.get_by_confirm_token(session, hash_session_token(token))
    if settings is None or settings.confirm_expires_at is None:
        raise ConfirmationInvalidError
    if settings.is_confirmed:
        return
    now = clock.now()
    if settings.confirm_expires_at <= now:
        raise ConfirmationInvalidError
    settings.confirmed_at = now
    await session.flush()


async def unsubscribe(session: AsyncSession, token: str) -> None:
    settings = await repository.get_by_unsubscribe_token(session, token)
    if settings is None:
        raise UnsubscribeLinkInvalidError
    _turn_off(settings)
    await session.flush()
