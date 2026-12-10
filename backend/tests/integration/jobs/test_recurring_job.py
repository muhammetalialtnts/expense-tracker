"""The recurring payments job (`post_due_payments` and the locked `run_recurring_job`).

Payments are created through the API on 2026-01-15 (the frozen clock); the clock then moves on and
the job runs directly in the test's database session. Results are read from the database, because
moving the clock more than 30 days ahead would sign the API client out.
"""

import logging
import uuid
from collections.abc import AsyncIterator
from datetime import UTC, date, datetime
from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import NullPool, func, select, update
from sqlalchemy.ext.asyncio import (
    AsyncConnection,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.jobs import recurring as job
from app.jobs.recurring import (
    RECURRING_JOB_LOCK_KEY,
    JobSummary,
    post_due_payments,
    run_recurring_job,
)
from app.models import RecurringPayment, RecurringStatus, Transaction
from tests.integration.conftest import Book, post_json
from tests.integration.recurring.conftest import RECURRING, make_payment
from tests.support.clock import FrozenClock


async def make_auto_payment(client: AsyncClient, book: Book, **overrides: Any) -> uuid.UUID:
    payment = await make_payment(client, book, auto_post=True, **overrides)
    return uuid.UUID(payment["id"])


def move_clock_to(clock: FrozenClock, at: datetime) -> None:
    clock.advance(at - clock.now())


async def posted_occurrences(session: AsyncSession, payment_id: uuid.UUID) -> list[date]:
    statement = (
        select(Transaction.occurred_on, Transaction.occurrence_date)
        .where(Transaction.recurring_payment_id == payment_id)
        .order_by(Transaction.occurrence_date)
    )
    rows = (await session.execute(statement)).all()
    # The job dates each transaction on the day its occurrence fell due.
    assert all(occurred_on == occurrence for occurred_on, occurrence in rows)
    return [occurrence for _, occurrence in rows]


async def load_payment(session: AsyncSession, payment_id: uuid.UUID) -> RecurringPayment:
    statement = (
        select(RecurringPayment)
        .where(RecurringPayment.id == payment_id)
        .execution_options(populate_existing=True)
    )
    return (await session.execute(statement)).scalar_one()


# --- catch-up --------------------------------------------------------------------------------


async def test_catches_up_every_missed_occurrence(
    ada: AsyncClient, book: Book, db_session: AsyncSession, clock: FrozenClock
) -> None:
    payment_id = await make_auto_payment(ada, book)  # monthly from 2026-01-31
    move_clock_to(clock, datetime(2026, 4, 15, 12, tzinfo=UTC))

    summary = await post_due_payments(db_session, clock)

    assert summary == JobSummary(posted=3)
    assert await posted_occurrences(db_session, payment_id) == [
        date(2026, 1, 31),
        date(2026, 2, 28),
        date(2026, 3, 31),
    ]
    assert (await load_payment(db_session, payment_id)).next_due_date == date(2026, 4, 30)


async def test_posts_an_occurrence_on_its_due_day(
    ada: AsyncClient, book: Book, db_session: AsyncSession, clock: FrozenClock
) -> None:
    payment_id = await make_auto_payment(ada, book, start_date="2026-01-15")

    assert await post_due_payments(db_session, clock) == JobSummary(posted=1)
    assert await posted_occurrences(db_session, payment_id) == [date(2026, 1, 15)]


async def test_nothing_is_posted_before_the_due_date(
    ada: AsyncClient, book: Book, db_session: AsyncSession, clock: FrozenClock
) -> None:
    payment_id = await make_auto_payment(ada, book)
    move_clock_to(clock, datetime(2026, 1, 30, 23, 59, tzinfo=UTC))

    assert await post_due_payments(db_session, clock) == JobSummary()
    assert await posted_occurrences(db_session, payment_id) == []


async def test_end_date_reached_during_catch_up_ends_the_payment(
    ada: AsyncClient, book: Book, db_session: AsyncSession, clock: FrozenClock
) -> None:
    payment_id = await make_auto_payment(ada, book, end_date="2026-03-15")
    move_clock_to(clock, datetime(2026, 5, 1, 12, tzinfo=UTC))

    assert await post_due_payments(db_session, clock) == JobSummary(posted=2)

    assert await posted_occurrences(db_session, payment_id) == [
        date(2026, 1, 31),
        date(2026, 2, 28),
    ]
    payment = await load_payment(db_session, payment_id)
    assert payment.status is RecurringStatus.ENDED
    assert payment.next_due_date is None


async def test_posted_transactions_use_the_payment_details(
    ada: AsyncClient, book: Book, db_session: AsyncSession, clock: FrozenClock
) -> None:
    payment_id = await make_auto_payment(
        ada, book, type="income", category_id=book.salary, amount_minor=5000, payee="Acme"
    )
    move_clock_to(clock, datetime(2026, 2, 1, tzinfo=UTC))

    await post_due_payments(db_session, clock)

    transaction = (
        await db_session.execute(
            select(Transaction).where(Transaction.recurring_payment_id == payment_id)
        )
    ).scalar_one()
    assert transaction.type == "income"
    assert transaction.amount_minor == 5000
    assert transaction.currency == "USD"
    assert str(transaction.account_id) == book.bank
    assert str(transaction.category_id) == book.salary
    assert transaction.payee == "Acme"


# --- idempotency ------------------------------------------------------------------------------


async def test_running_twice_posts_each_occurrence_once(
    ada: AsyncClient, book: Book, db_session: AsyncSession, clock: FrozenClock
) -> None:
    payment_id = await make_auto_payment(ada, book)
    move_clock_to(clock, datetime(2026, 3, 1, tzinfo=UTC))

    assert await post_due_payments(db_session, clock) == JobSummary(posted=2)
    assert await post_due_payments(db_session, clock) == JobSummary()

    assert len(await posted_occurrences(db_session, payment_id)) == 2


async def test_an_occurrence_already_posted_is_skipped(
    ada: AsyncClient, book: Book, db_session: AsyncSession, clock: FrozenClock
) -> None:
    payment = await make_payment(ada, book, auto_post=True)
    payment_id = uuid.UUID(payment["id"])
    # Paid by hand, but the payment still points at that occurrence (as if the job read it
    # just before the manual payment was saved).
    await post_json(ada, f"{RECURRING}/{payment_id}/pay", {})
    await db_session.execute(
        update(RecurringPayment)
        .where(RecurringPayment.id == payment_id)
        .values(next_due_date=date(2026, 1, 31))
    )
    move_clock_to(clock, datetime(2026, 2, 15, tzinfo=UTC))

    assert await post_due_payments(db_session, clock) == JobSummary(already_posted=1)

    count = select(func.count()).where(Transaction.recurring_payment_id == payment_id)
    assert (await db_session.execute(count)).scalar_one() == 1
    assert (await load_payment(db_session, payment_id)).next_due_date == date(2026, 2, 28)


# --- what is not posted -----------------------------------------------------------------------


async def test_skips_paused_ended_and_remind_only_payments(
    ada: AsyncClient, book: Book, db_session: AsyncSession, clock: FrozenClock
) -> None:
    remind_only = uuid.UUID((await make_payment(ada, book, auto_post=False))["id"])
    paused = await make_auto_payment(ada, book)
    response = await ada.post(f"{RECURRING}/{paused}/pause")
    assert response.status_code == HTTPStatus.OK
    ended = await make_auto_payment(ada, book, end_date="2026-01-31")
    await post_json(ada, f"{RECURRING}/{ended}/pay", {})
    move_clock_to(clock, datetime(2026, 4, 1, tzinfo=UTC))

    assert await post_due_payments(db_session, clock) == JobSummary()

    for payment_id in (remind_only, paused):
        assert await posted_occurrences(db_session, payment_id) == []
    assert (await load_payment(db_session, ended)).status is RecurringStatus.ENDED


# --- the user's timezone ----------------------------------------------------------------------


@pytest.mark.parametrize(
    ("timezone", "now", "is_due"),
    [
        # 2026-01-30 12:00 UTC is already 31 January (01:00) in Auckland (UTC+13).
        ("Pacific/Auckland", datetime(2026, 1, 30, 12, tzinfo=UTC), True),
        ("Pacific/Auckland", datetime(2026, 1, 30, 10, 59, tzinfo=UTC), False),
        ("UTC", datetime(2026, 1, 30, 23, 59, tzinfo=UTC), False),
        ("UTC", datetime(2026, 1, 31, 0, 0, tzinfo=UTC), True),
        # 2026-01-31 07:00 UTC is still 30 January (23:00) in Los Angeles (UTC-8).
        ("America/Los_Angeles", datetime(2026, 1, 31, 7, 59, tzinfo=UTC), False),
        ("America/Los_Angeles", datetime(2026, 1, 31, 8, 0, tzinfo=UTC), True),
    ],
)
async def test_due_date_follows_the_users_timezone(
    ada: AsyncClient,
    book: Book,
    db_session: AsyncSession,
    clock: FrozenClock,
    timezone: str,
    now: datetime,
    is_due: bool,
) -> None:
    response = await ada.patch("/api/v1/me", json={"timezone": timezone})
    assert response.status_code == HTTPStatus.OK, response.text
    payment_id = await make_auto_payment(ada, book)  # due 2026-01-31
    move_clock_to(clock, now)

    await post_due_payments(db_session, clock)

    expected = [date(2026, 1, 31)] if is_due else []
    assert await posted_occurrences(db_session, payment_id) == expected


# --- failures ---------------------------------------------------------------------------------


async def test_one_failing_payment_does_not_stop_the_others(
    ada: AsyncClient,
    book: Book,
    db_session: AsyncSession,
    clock: FrozenClock,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    broken = await make_auto_payment(ada, book, name="Broken")
    healthy = await make_auto_payment(ada, book, name="Healthy")
    record_occurrence = job.service.record_occurrence

    async def fail_on_second_occurrence(
        session: AsyncSession, payment: RecurringPayment, **kwargs: Any
    ) -> Any:
        if payment.id == broken and payment.next_due_date == date(2026, 2, 28):
            raise RuntimeError("boom")
        return await record_occurrence(session, payment, **kwargs)

    monkeypatch.setattr(job.service, "record_occurrence", fail_on_second_occurrence)
    move_clock_to(clock, datetime(2026, 3, 1, tzinfo=UTC))

    with caplog.at_level(logging.ERROR, logger=job.__name__):
        summary = await post_due_payments(db_session, clock)

    assert summary == JobSummary(posted=2, failed_payments=1)
    assert await posted_occurrences(db_session, healthy) == [date(2026, 1, 31), date(2026, 2, 28)]
    # The broken payment's whole catch-up is rolled back, so the next run retries all of it.
    assert await posted_occurrences(db_session, broken) == []
    assert (await load_payment(db_session, broken)).next_due_date == date(2026, 1, 31)
    assert str(broken) in caplog.text


# --- advisory lock ----------------------------------------------------------------------------


@pytest.fixture
async def other_connection(migrated_database: str) -> AsyncIterator[AsyncConnection]:
    """A second database connection, standing in for another API process."""
    engine = create_async_engine(migrated_database, poolclass=NullPool)
    async with engine.connect() as connection:
        yield connection
    await engine.dispose()


async def test_run_posts_due_payments_under_the_lock(
    ada: AsyncClient,
    book: Book,
    db_session: AsyncSession,
    db_session_factory: async_sessionmaker[AsyncSession],
    clock: FrozenClock,
) -> None:
    payment_id = await make_auto_payment(ada, book)
    move_clock_to(clock, datetime(2026, 2, 1, tzinfo=UTC))

    assert await run_recurring_job(db_session_factory, clock) == JobSummary(posted=1)
    assert await posted_occurrences(db_session, payment_id) == [date(2026, 1, 31)]


async def test_run_skips_while_another_process_holds_the_lock(
    ada: AsyncClient,
    book: Book,
    db_session: AsyncSession,
    db_session_factory: async_sessionmaker[AsyncSession],
    clock: FrozenClock,
    other_connection: AsyncConnection,
) -> None:
    payment_id = await make_auto_payment(ada, book)
    move_clock_to(clock, datetime(2026, 2, 1, tzinfo=UTC))
    async with other_connection.begin():
        held = await other_connection.scalar(
            select(func.pg_try_advisory_xact_lock(RECURRING_JOB_LOCK_KEY))
        )
        assert held

        assert await run_recurring_job(db_session_factory, clock) is None

    assert await posted_occurrences(db_session, payment_id) == []
    # Once the other process has finished, the next tick runs.
    assert await run_recurring_job(db_session_factory, clock) == JobSummary(posted=1)
