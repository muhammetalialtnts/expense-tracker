import uuid
from collections.abc import Collection, Sequence
from datetime import datetime

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import EmailSettings, Notification, User

_WANTS_EMAILS = (EmailSettings.enabled_at.is_not(None), EmailSettings.confirmed_at.is_not(None))


async def list_recipient_ids(session: AsyncSession) -> Sequence[uuid.UUID]:
    """Everyone who turned the emails on and confirmed the address."""
    statement = select(EmailSettings.user_id).where(*_WANTS_EMAILS).order_by(EmailSettings.user_id)
    return (await session.scalars(statement)).all()


async def lock_recipient(
    session: AsyncSession, user_id: uuid.UUID
) -> tuple[EmailSettings, User] | None:
    """`None` if they turned the emails off meanwhile, or another run is busy with them."""
    statement = (
        select(EmailSettings, User)
        .join(User, User.id == EmailSettings.user_id)
        .where(EmailSettings.user_id == user_id, *_WANTS_EMAILS)
        .with_for_update(of=EmailSettings, skip_locked=True)
    )
    row = (await session.execute(statement)).one_or_none()
    return None if row is None else (row[0], row[1])


async def list_new_notifications(
    session: AsyncSession, user_id: uuid.UUID, *, since: datetime
) -> Sequence[Notification]:
    """Newest first: not sent before, and neither read nor deleted in the app."""
    statement = (
        select(Notification)
        .where(
            Notification.user_id == user_id,
            Notification.emailed_at.is_(None),
            Notification.read_at.is_(None),
            Notification.deleted_at.is_(None),
            Notification.created_at >= since,
        )
        .order_by(
            Notification.created_at.desc(), Notification.event_date.desc(), Notification.event_key
        )
    )
    return (await session.scalars(statement)).all()


async def unmark_emailed(
    session: AsyncSession, user_id: uuid.UUID, notification_ids: Collection[uuid.UUID]
) -> None:
    await session.execute(
        update(Notification)
        .where(Notification.user_id == user_id, Notification.id.in_(notification_ids))
        .values(emailed_at=None)
    )
