"""Notifications for the signed-in user. What notifies, and when, is in `events.py`."""

import uuid
from collections.abc import Collection, Sequence

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.models import Notification, User
from app.modules.notifications import repository
from app.modules.notifications.errors import NotificationNotFoundError
from app.modules.notifications.events import find_events


async def store_new_events(session: AsyncSession, user: User, clock: Clock) -> None:
    """Has to come before every read: nothing else looks for events."""
    events = await find_events(session, user, clock)
    await repository.add_new(session, user.id, events, now=clock.now())


async def list_notifications(
    session: AsyncSession, user: User, clock: Clock, *, limit: int, offset: int
) -> tuple[Sequence[Notification], int]:
    await store_new_events(session, user, clock)
    return await repository.list_notifications(session, user.id, limit=limit, offset=offset)


async def count_unread(session: AsyncSession, user: User, clock: Clock) -> int:
    await store_new_events(session, user, clock)
    return await repository.count_unread(session, user.id)


async def get_notification(
    session: AsyncSession, user: User, notification_id: uuid.UUID
) -> Notification:
    notification = await repository.get_notification(session, user.id, notification_id)
    if notification is None:
        raise NotificationNotFoundError
    return notification


async def mark_read(
    session: AsyncSession, user: User, clock: Clock, notification_id: uuid.UUID
) -> Notification:
    notification = await get_notification(session, user, notification_id)
    if notification.read_at is None:
        notification.read_at = clock.now()
        await session.flush()
    return notification


async def mark_all_read(session: AsyncSession, user: User, clock: Clock) -> None:
    await repository.mark_all_read(session, user.id, now=clock.now())


async def delete_notification(
    session: AsyncSession, user: User, clock: Clock, notification_id: uuid.UUID
) -> None:
    notification = await get_notification(session, user, notification_id)
    await delete_notifications(session, user, clock, [notification.id])


async def delete_notifications(
    session: AsyncSession, user: User, clock: Clock, ids: Collection[uuid.UUID]
) -> None:
    """Ids that are not (or no longer) the user's are ignored: they are gone either way."""
    await repository.delete_notifications(session, user.id, ids, now=clock.now())
