"""Database access for recurring payments. Every query is scoped to one user, except the
recurring job's `list_due_auto_post_payments`."""

import uuid
from datetime import date

from sqlalchemy import BigInteger, cast, exists, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import EntryType, RecurringPayment, RecurringStatus, Transaction, User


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


async def list_due_auto_post_payments(
    session: AsyncSession, *, due_on_or_before: date
) -> list[tuple[RecurringPayment, str]]:
    """Active `auto_post` payments of **every** user due by the date, with the owner's timezone.

    The only cross-user query: the recurring job posts for all users. Soonest due first."""
    statement = (
        select(RecurringPayment, User.timezone)
        .join(User, User.id == RecurringPayment.user_id)
        .where(
            RecurringPayment.status == RecurringStatus.ACTIVE,
            RecurringPayment.auto_post.is_(True),
            RecurringPayment.next_due_date <= due_on_or_before,
        )
        .order_by(RecurringPayment.next_due_date, RecurringPayment.id)
    )
    return [(payment, timezone) for payment, timezone in (await session.execute(statement)).all()]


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


async def list_active_subscriptions_due_between(
    session: AsyncSession, user_id: uuid.UUID, *, first_day: date, last_day: date
) -> list[RecurringPayment]:
    """The user's active subscriptions whose next due date is in [first_day, last_day]."""
    statement = select(RecurringPayment).where(
        RecurringPayment.user_id == user_id,
        RecurringPayment.is_subscription.is_(True),
        RecurringPayment.status == RecurringStatus.ACTIVE,
        RecurringPayment.next_due_date >= first_day,
        RecurringPayment.next_due_date <= last_day,
    )
    return list((await session.execute(statement)).scalars())


async def list_current_subscriptions(
    session: AsyncSession, user_id: uuid.UUID
) -> list[RecurringPayment]:
    """The user's subscriptions that have not ended: active and paused."""
    statement = select(RecurringPayment).where(
        RecurringPayment.user_id == user_id,
        RecurringPayment.is_subscription.is_(True),
        RecurringPayment.status != RecurringStatus.ENDED,
    )
    return list((await session.execute(statement)).scalars())


async def sum_subscription_spending(
    session: AsyncSession, user_id: uuid.UUID, *, start: date, end: date
) -> list[tuple[str, int]]:
    """What subscriptions cost per currency: their payments dated in [start, end).

    Payments of a subscription that was deleted since are no longer linked to it, so not counted."""
    statement = (
        # SUM(bigint) is numeric in Postgres; amounts are bounded, so bigint is safe.
        select(Transaction.currency, cast(func.sum(Transaction.amount_minor), BigInteger))
        .join(RecurringPayment, RecurringPayment.id == Transaction.recurring_payment_id)
        .where(
            Transaction.user_id == user_id,
            Transaction.type == EntryType.EXPENSE,
            Transaction.occurred_on >= start,
            Transaction.occurred_on < end,
            RecurringPayment.is_subscription.is_(True),
        )
        .group_by(Transaction.currency)
    )
    return [(currency, total) for currency, total in (await session.execute(statement)).all()]
