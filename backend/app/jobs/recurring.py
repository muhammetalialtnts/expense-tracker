"""The recurring payments job: post every `auto_post` occurrence that has fallen due.

`post_due_payments` holds the logic and runs inside the caller's session, so tests call it directly
with a frozen clock. `run_recurring_job` is what the scheduler calls: it opens its own transaction
and takes a Postgres advisory lock, so only one process posts at a time.
"""

import logging
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.clock import Clock
from app.core.live_updates import LiveUpdates
from app.domain.dates import parse_timezone, today_in
from app.models import RecurringPayment, RecurringStatus
from app.modules.notifications import repository as notifications
from app.modules.notifications.events import payment_posted
from app.modules.recurring import repository, service
from app.modules.transactions.errors import OccurrenceAlreadyPostedError

logger = logging.getLogger(__name__)

#: Key of the transaction-level advisory lock that makes the job single-runner across processes.
#: Any fixed 64-bit number works; this one spells "RECURR" in ASCII.
RECURRING_JOB_LOCK_KEY = 0x5245_4355_5252
#: The furthest ahead of UTC any timezone is (Pacific/Kiritimati, UTC+14). Payments due by
#: "today" in some user's timezone are always due by this much after the UTC date.
MAX_UTC_OFFSET = timedelta(hours=14)


@dataclass(frozen=True)
class JobSummary:
    """What one run did. `failed_payments` counts payments rolled back after an error."""

    posted: int = 0
    already_posted: int = 0
    failed_payments: int = 0
    notified_user_ids: frozenset[uuid.UUID] = field(default=frozenset(), compare=False)


@dataclass
class _Tally:
    posted: int = 0
    already_posted: int = 0


async def _post_payment_until(
    session: AsyncSession, payment: RecurringPayment, timezone: str, now: datetime, tally: _Tally
) -> None:
    """Post each occurrence due on or before today, dated on its own date, and notify the owner."""
    today = today_in(parse_timezone(timezone), now)
    posted = []
    while (
        payment.status is RecurringStatus.ACTIVE
        and payment.next_due_date is not None
        and payment.next_due_date <= today
    ):
        event = payment_posted(payment, payment.next_due_date)
        try:
            await service.record_occurrence(session, payment, occurred_on=payment.next_due_date)
            posted.append(event)
            tally.posted += 1
        except OccurrenceAlreadyPostedError:
            # Already paid (by hand, or by an earlier run that moved on): the occurrence is done.
            await service.skip_posted_occurrence(session, payment)
            tally.already_posted += 1
    await notifications.add_new(session, payment.user_id, posted, now=now)


async def post_due_payments(session: AsyncSession, clock: Clock) -> JobSummary:
    """Post every missed and due occurrence of all active `auto_post` payments.

    "Due" means on or before today in the payment owner's timezone. Each payment runs in its own
    savepoint: if one fails, its changes are rolled back and logged and the others still post."""
    now = clock.now()
    candidates = await repository.list_due_auto_post_payments(
        session, due_on_or_before=(now + MAX_UTC_OFFSET).date()
    )
    posted = already_posted = failed = 0
    notified: set[uuid.UUID] = set()
    for payment, timezone in candidates:
        payment_id, user_id = payment.id, payment.user_id
        tally = _Tally()
        try:
            async with session.begin_nested():
                await _post_payment_until(session, payment, timezone, now, tally)
        # Deliberately broad: one broken payment must not stop every other user's payments.
        # The savepoint has rolled its changes back and the error is logged with its traceback.
        except Exception:
            logger.exception("Recurring job failed to post payment %s", payment_id)
            failed += 1
            continue
        posted += tally.posted
        if tally.posted:
            notified.add(user_id)
        already_posted += tally.already_posted
    return JobSummary(
        posted=posted,
        already_posted=already_posted,
        failed_payments=failed,
        notified_user_ids=frozenset(notified),
    )


async def _try_lock(session: AsyncSession) -> bool:
    """Take the job's lock for the current transaction; `False` if another process holds it."""
    locked = await session.scalar(select(func.pg_try_advisory_xact_lock(RECURRING_JOB_LOCK_KEY)))
    return bool(locked)


async def run_recurring_job(
    session_factory: async_sessionmaker[AsyncSession],
    clock: Clock,
    live_updates: LiveUpdates | None = None,
) -> JobSummary | None:
    """One scheduler tick: post due payments in one transaction, unless another process is
    already doing so (then return `None`). The lock is released when the transaction ends."""
    async with session_factory() as session, session.begin():
        if not await _try_lock(session):
            logger.info("Recurring job skipped: another process holds the lock")
            return None
        summary = await post_due_payments(session, clock)
    if live_updates is not None:
        await live_updates.publish(summary.notified_user_ids)
    logger.info(
        "Recurring job posted %d, found %d already posted, %d payments failed",
        summary.posted,
        summary.already_posted,
        summary.failed_payments,
    )
    return summary
