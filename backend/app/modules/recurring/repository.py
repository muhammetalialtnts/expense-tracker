"""Database access for recurring payments. Every query is scoped to one user."""

import uuid
from datetime import date

from sqlalchemy import exists, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import RecurringPayment, RecurringStatus


async def get_payment(
    session: AsyncSession, user_id: uuid.UUID, payment_id: uuid.UUID
) -> RecurringPayment | None:
    statement = select(RecurringPayment).where(
        RecurringPayment.id == payment_id, RecurringPayment.user_id == user_id
    )
    return (await session.execute(statement)).scalar_one_or_none()


async def list_payments(
    session: AsyncSession,
    user_id: uuid.UUID,
    *,
    status: RecurringStatus | None,
    limit: int,
    offset: int,
) -> tuple[list[RecurringPayment], int]:
    """Soonest due first; ended payments (no due date) last; then by name."""
    conditions = [RecurringPayment.user_id == user_id]
    if status is not None:
        conditions.append(RecurringPayment.status == status)
    total = (
        await session.execute(select(func.count()).select_from(RecurringPayment).where(*conditions))
    ).scalar_one()
    statement = (
        select(RecurringPayment)
        .where(*conditions)
        .order_by(
            RecurringPayment.next_due_date.asc().nulls_last(),
            RecurringPayment.name,
            RecurringPayment.id,
        )
        .limit(limit)
        .offset(offset)
    )
    payments = list((await session.execute(statement)).scalars())
    return payments, total


async def add_payment(session: AsyncSession, payment: RecurringPayment) -> None:
    session.add(payment)
    await session.flush()


async def delete_payment(session: AsyncSession, payment: RecurringPayment) -> None:
    await session.delete(payment)
    await session.flush()


async def account_has_payments(session: AsyncSession, account_id: uuid.UUID) -> bool:
    statement = select(exists().where(RecurringPayment.account_id == account_id))
    return bool((await session.execute(statement)).scalar_one())


async def category_has_payments(session: AsyncSession, category_id: uuid.UUID) -> bool:
    statement = select(exists().where(RecurringPayment.category_id == category_id))
    return bool((await session.execute(statement)).scalar_one())


async def move_category_payments(
    session: AsyncSession, from_category_id: uuid.UUID, to_category_id: uuid.UUID
) -> None:
    await session.execute(
        update(RecurringPayment)
        .where(RecurringPayment.category_id == from_category_id)
        .values(category_id=to_category_id, updated_at=func.now())
    )


async def list_active_payments_due_by(
    session: AsyncSession, user_id: uuid.UUID, last_day: date
) -> list[RecurringPayment]:
    """The user's active payments whose next due date is on or before `last_day`."""
    statement = select(RecurringPayment).where(
        RecurringPayment.user_id == user_id,
        RecurringPayment.status == RecurringStatus.ACTIVE,
        RecurringPayment.next_due_date <= last_day,
    )
    return list((await session.execute(statement)).scalars())
