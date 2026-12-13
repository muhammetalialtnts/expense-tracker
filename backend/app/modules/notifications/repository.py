"""Database access for notifications. Every query is scoped to one user and skips deleted ones."""

import uuid
from collections.abc import Collection, Sequence
from dataclasses import asdict, dataclass
from datetime import date, datetime

from sqlalchemy import ColumnElement, func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Notification, NotificationKind


@dataclass(frozen=True, kw_only=True)
class NewNotification:
    """`event_key` names the event, so that it notifies only once."""

    event_key: str
    kind: NotificationKind
    event_date: date
    amount_minor: int | None = None
    currency: str | None = None
    subject: str | None = None
    limit_minor: int | None = None
    budget_id: uuid.UUID | None = None
    recurring_payment_id: uuid.UUID | None = None
    household_id: uuid.UUID | None = None
    household_settlement_id: uuid.UUID | None = None
    shared_expense_id: uuid.UUID | None = None
    actor_name: str | None = None


@dataclass(frozen=True, kw_only=True)
class PriceChange(NewNotification):
    """Always has both prices, so the assistant can read them too."""

    amount_minor: int
    limit_minor: int
    currency: str


def _visible(user_id: uuid.UUID) -> list[ColumnElement[bool]]:
    return [Notification.user_id == user_id, Notification.deleted_at.is_(None)]


async def add_new(
    session: AsyncSession, user_id: uuid.UUID, events: Collection[NewNotification], *, now: datetime
) -> None:
    """Store the events that have not notified before."""
    if not events:
        return
    rows = [
        {**asdict(event), "user_id": user_id, "created_at": now}
        # One insert order, so two requests can't deadlock.
        for event in sorted(events, key=lambda event: event.event_key)
    ]
    await session.execute(
        insert(Notification)
        .values(rows)
        .on_conflict_do_nothing(index_elements=[Notification.user_id, Notification.event_key])
    )


async def list_notifications(
    session: AsyncSession, user_id: uuid.UUID, *, limit: int, offset: int
) -> tuple[Sequence[Notification], int]:
    """Newest first."""
    conditions = _visible(user_id)
    total = (
        await session.execute(select(func.count()).select_from(Notification).where(*conditions))
    ).scalar_one()
    statement = (
        select(Notification)
        .where(*conditions)
        .order_by(
            Notification.created_at.desc(), Notification.event_date.desc(), Notification.event_key
        )
        .limit(limit)
        .offset(offset)
    )
    return (await session.scalars(statement)).all(), total


async def count_unread(session: AsyncSession, user_id: uuid.UUID) -> int:
    statement = (
        select(func.count())
        .select_from(Notification)
        .where(*_visible(user_id), Notification.read_at.is_(None))
    )
    return (await session.execute(statement)).scalar_one()


async def get_notification(
    session: AsyncSession, user_id: uuid.UUID, notification_id: uuid.UUID
) -> Notification | None:
    statement = select(Notification).where(*_visible(user_id), Notification.id == notification_id)
    return (await session.execute(statement)).scalar_one_or_none()


async def mark_all_read(session: AsyncSession, user_id: uuid.UUID, *, now: datetime) -> None:
    await session.execute(
        update(Notification)
        .where(*_visible(user_id), Notification.read_at.is_(None))
        .values(read_at=now)
    )


async def delete_notifications(
    session: AsyncSession, user_id: uuid.UUID, ids: Collection[uuid.UUID], *, now: datetime
) -> None:
    await session.execute(
        update(Notification)
        .where(*_visible(user_id), Notification.id.in_(ids))
        .values(deleted_at=now)
    )
