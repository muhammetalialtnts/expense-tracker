"""One email a day with a user's new notifications.

They are marked as sent, and that is committed, before the email goes out. If the process stops in
between, that email is lost: better than sending it again every day. When the mail service refuses
the email the marks are taken back, so the next day's email has them.
"""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.clock import Clock
from app.core.mailer import EmailFailedError, Mailer
from app.domain.dates import parse_timezone, today_in
from app.domain.localization import Language
from app.models import EmailSettings, Notification, User
from app.modules.daily_email import repository
from app.modules.daily_email.explanations import Explainer
from app.modules.daily_email.texts import daily_email
from app.modules.notifications.service import store_new_events


@dataclass(frozen=True)
class _Prepared:
    user: User
    settings: EmailSettings
    notifications: Sequence[Notification]
    previous_day: date | None


async def send_daily_email(
    session_factory: async_sessionmaker[AsyncSession],
    mailer: Mailer,
    clock: Clock,
    *,
    origin: str,
    user_id: uuid.UUID,
    explainer: Explainer | None = None,
) -> bool:
    """Whether an email was sent. Raises `EmailFailedError` when it could not be."""
    async with session_factory() as session, session.begin():
        prepared = await _prepare(session, clock, user_id)
    if prepared is None:
        return False
    settings = prepared.settings
    language = Language(settings.language)
    explanations: dict[uuid.UUID, str] = {}
    if explainer is not None and settings.has_ai_explanations:
        explanations = await explainer.explain(prepared.user, prepared.notifications, language)
    email = daily_email(
        to=prepared.user.email,
        language=language,
        origin=origin,
        unsubscribe_token=settings.unsubscribe_token,
        notifications=prepared.notifications,
        explanations=explanations,
    )
    try:
        await mailer.send(email)
    except EmailFailedError:
        async with session_factory() as session, session.begin():
            await _take_back(session, user_id, prepared)
        raise
    return True


async def _prepare(session: AsyncSession, clock: Clock, user_id: uuid.UUID) -> _Prepared | None:
    found = await repository.lock_recipient(session, user_id)
    if found is None:
        return None
    settings, user = found
    now = clock.now()
    today = today_in(parse_timezone(user.timezone), now)
    if settings.last_emailed_on == today or settings.enabled_at is None:
        return None
    await store_new_events(session, user, clock)
    # Nothing from before they turned the emails on: the first one would be a pile of old news.
    notifications = await repository.list_new_notifications(
        session, user.id, since=settings.enabled_at
    )
    if not notifications:
        return None
    prepared = _Prepared(
        user=user,
        settings=settings,
        notifications=notifications,
        previous_day=settings.last_emailed_on,
    )
    for notification in notifications:
        notification.emailed_at = now
    settings.last_emailed_on = today
    return prepared


async def _take_back(session: AsyncSession, user_id: uuid.UUID, prepared: _Prepared) -> None:
    sent_ids = [notification.id for notification in prepared.notifications]
    await repository.unmark_emailed(session, user_id, sent_ids)
    settings = await session.get(EmailSettings, user_id)
    if settings is not None:
        settings.last_emailed_on = prepared.previous_day
