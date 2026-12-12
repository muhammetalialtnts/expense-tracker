"""Recurring payments for the signed-in user.

`next_due_date` is the occurrence that is due next; paying it moves the date on along the
schedule (`app/domain/schedule.py`). A payment with no occurrence left is `ended`. Pausing keeps
the due date; resuming skips the occurrences that fell due while it was paused.
"""

import uuid
from collections import defaultdict
from collections.abc import Collection, Iterator
from dataclasses import dataclass
from datetime import date, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.domain.dates import parse_timezone, today_in
from app.domain.schedule import (
    InvalidScheduleError,
    Schedule,
    iter_occurrences,
    next_due_after,
    next_due_on_or_after,
)
from app.models import Account, RecurringPayment, RecurringStatus, RecurringType, Transaction, User
from app.modules.accounts import repository as accounts
from app.modules.categories import repository as categories
from app.modules.receipts.storage import ReceiptStore
from app.modules.recurring import repository
from app.modules.recurring.errors import (
    InvalidRecurringPaymentError,
    NotLastPaymentError,
    RecurringPaymentNotActiveError,
    RecurringPaymentNotFoundError,
    RecurringPaymentNotPausedError,
)
from app.modules.recurring.schemas import (
    RecurringPaymentCreate,
    RecurringPaymentPay,
    RecurringPaymentUpdate,
)
from app.modules.transactions import repository as transactions_repository
from app.modules.transactions import service as transactions
from app.modules.transactions.repository import TransactionView

#: Fields that change when the payment falls due, so changing them recalculates `next_due_date`.
_SCHEDULE_FIELDS = {"frequency", "interval", "start_date", "end_date"}
_PLAIN_FIELDS = {"name", "amount_minor", "payee", "auto_post"}


@dataclass(frozen=True)
class PaidOccurrence:
    payment: RecurringPayment
    transaction: TransactionView


@dataclass(frozen=True)
class SubscriptionLink:
    """Marks a payment as a subscription; both ids are `None` for a service of the user's own."""

    service_id: str | None
    plan_id: str | None


def _today(user: User, clock: Clock) -> date:
    return today_in(parse_timezone(user.timezone), clock.now())


def _schedule(payment: RecurringPayment) -> Schedule:
    return Schedule(
        frequency=payment.frequency,
        interval=payment.interval,
        start_date=payment.start_date,
        end_date=payment.end_date,
    )


def _checked_schedule(payment: RecurringPayment) -> Schedule:
    try:
        return _schedule(payment)
    except InvalidScheduleError as exc:
        raise InvalidRecurringPaymentError(str(exc)) from exc


async def _own_account(session: AsyncSession, user: User, account_id: uuid.UUID) -> Account:
    found = await accounts.get_account(session, user.id, account_id)
    if found is None:
        raise InvalidRecurringPaymentError("The account does not exist")
    return found.account


async def _check_category(
    session: AsyncSession, user: User, category_id: uuid.UUID, payment_type: RecurringType
) -> None:
    category = await categories.get_category(session, user.id, category_id)
    if category is None:
        raise InvalidRecurringPaymentError("The category does not exist")
    if category.kind.value != payment_type.value:
        raise InvalidRecurringPaymentError(
            f"An {payment_type.value} needs an {payment_type.value} category"
        )


def _set_next_due(payment: RecurringPayment, next_due: date | None) -> None:
    """Store the next due date; no date left means the payment has ended."""
    payment.next_due_date = next_due
    if next_due is None:
        payment.status = RecurringStatus.ENDED
    elif payment.status is RecurringStatus.ENDED:
        payment.status = RecurringStatus.ACTIVE


async def _get_or_404(session: AsyncSession, user: User, payment_id: uuid.UUID) -> RecurringPayment:
    payment = await repository.get_payment(session, user.id, payment_id)
    if payment is None:
        raise RecurringPaymentNotFoundError
    return payment


async def _save(session: AsyncSession, payment: RecurringPayment) -> RecurringPayment:
    await session.flush()
    # `updated_at` is set by the database, so reload the row rather than leave it expired.
    await session.refresh(payment)
    return payment


async def list_payments(
    session: AsyncSession,
    user: User,
    *,
    status: RecurringStatus | None,
    limit: int,
    offset: int,
) -> tuple[list[RecurringPayment], int]:
    return await repository.list_payments(
        session, user.id, status=status, limit=limit, offset=offset
    )


async def get_payment(session: AsyncSession, user: User, payment_id: uuid.UUID) -> RecurringPayment:
    return await _get_or_404(session, user, payment_id)


async def create_payment(
    session: AsyncSession,
    user: User,
    clock: Clock,
    data: RecurringPaymentCreate,
    *,
    subscription: SubscriptionLink | None = None,
) -> RecurringPayment:
    account = await _own_account(session, user, data.account_id)
    await _check_category(session, user, data.category_id, data.type)
    payment = RecurringPayment(
        **data.model_dump(),
        user_id=user.id,
        currency=account.currency,
        status=RecurringStatus.ACTIVE,
        is_subscription=subscription is not None,
        catalogue_service_id=subscription.service_id if subscription else None,
        catalogue_plan_id=subscription.plan_id if subscription else None,
    )
    schedule = _checked_schedule(payment)
    # Occurrences before today are not posted: they are history the user records themselves.
    next_due = next_due_on_or_after(schedule, max(data.start_date, _today(user, clock)))
    if next_due is None:
        raise InvalidRecurringPaymentError("The end date has passed; nothing would fall due")
    payment.next_due_date = next_due
    await repository.add_payment(session, payment)
    return await _save(session, payment)


async def update_payment(
    session: AsyncSession,
    user: User,
    clock: Clock,
    payment_id: uuid.UUID,
    data: RecurringPaymentUpdate,
) -> RecurringPayment:
    payment = await _get_or_404(session, user, payment_id)
    sent = data.model_fields_set

    if data.account_id is not None:
        account = await _own_account(session, user, data.account_id)
        payment.account_id = account.id
        payment.currency = account.currency
    if data.category_id is not None:
        await _check_category(session, user, data.category_id, payment.type)
        payment.category_id = data.category_id
    for field, value in data.model_dump(include=(_PLAIN_FIELDS | _SCHEDULE_FIELDS) & sent).items():
        setattr(payment, field, value)

    if sent & _SCHEDULE_FIELDS:
        schedule = _checked_schedule(payment)
        # Continue from the occurrence that was due (an unpaid one stays due); an ended payment
        # whose end date moved later continues from today.
        reference = payment.next_due_date or _today(user, clock)
        _set_next_due(payment, next_due_on_or_after(schedule, reference))
    return await _save(session, payment)


async def delete_payment(session: AsyncSession, user: User, payment_id: uuid.UUID) -> None:
    """Its transactions stay (they are history); only their link to the payment is cleared."""
    await repository.delete_payment(session, await _get_or_404(session, user, payment_id))


async def pause_payment(
    session: AsyncSession, user: User, payment_id: uuid.UUID
) -> RecurringPayment:
    payment = await _get_or_404(session, user, payment_id)
    if payment.status is not RecurringStatus.ACTIVE:
        raise RecurringPaymentNotActiveError
    payment.status = RecurringStatus.PAUSED
    return await _save(session, payment)


async def resume_payment(
    session: AsyncSession, user: User, clock: Clock, payment_id: uuid.UUID
) -> RecurringPayment:
    """Occurrences that fell due while paused are skipped, not caught up on."""
    payment = await _get_or_404(session, user, payment_id)
    if payment.status is not RecurringStatus.PAUSED:
        raise RecurringPaymentNotPausedError
    assert payment.next_due_date is not None  # only ended payments have none
    payment.status = RecurringStatus.ACTIVE
    # A due date already in the future (paid ahead) stays; one in the past moves to today.
    reference = max(payment.next_due_date, _today(user, clock))
    _set_next_due(payment, next_due_on_or_after(_schedule(payment), reference))
    return await _save(session, payment)


async def record_occurrence(
    session: AsyncSession,
    payment: RecurringPayment,
    *,
    occurred_on: date,
    amount_minor: int | None = None,
) -> PaidOccurrence:
    """Post the due occurrence as a transaction and move the payment to its next due date.

    Shared by manual payment and the recurring job (T-032)."""
    occurrence_date = payment.next_due_date
    if payment.status is not RecurringStatus.ACTIVE or occurrence_date is None:
        raise RecurringPaymentNotActiveError
    transaction = await transactions.post_occurrence(
        session,
        payment,
        occurrence_date=occurrence_date,
        occurred_on=occurred_on,
        amount_minor=amount_minor or payment.amount_minor,
    )
    _set_next_due(payment, next_due_after(_schedule(payment), occurrence_date))
    return PaidOccurrence(payment=await _save(session, payment), transaction=transaction)


async def skip_posted_occurrence(session: AsyncSession, payment: RecurringPayment) -> None:
    """Move past the due occurrence because a transaction already pays it.

    Used by the recurring job when `record_occurrence` finds the occurrence already posted
    (e.g. paid by hand while the job was running): the occurrence is done, so carry on."""
    occurrence_date = payment.next_due_date
    if payment.status is not RecurringStatus.ACTIVE or occurrence_date is None:
        raise RecurringPaymentNotActiveError
    _set_next_due(payment, next_due_after(_schedule(payment), occurrence_date))
    await _save(session, payment)


async def pay_payment(
    session: AsyncSession,
    user: User,
    clock: Clock,
    payment_id: uuid.UUID,
    data: RecurringPaymentPay,
) -> PaidOccurrence:
    """Record the current occurrence as paid, dated today unless the body says otherwise."""
    payment = await _get_or_404(session, user, payment_id)
    return await record_occurrence(
        session,
        payment,
        occurred_on=data.occurred_on or _today(user, clock),
        amount_minor=data.amount_minor,
    )


async def list_last_payments(
    session: AsyncSession, user: User, payments: Collection[RecurringPayment]
) -> dict[uuid.UUID, Transaction]:
    """The transaction that paid each payment's latest occurrence, by recurring payment id."""
    entries = await transactions_repository.latest_occurrence_entries(
        session, user.id, [payment.id for payment in payments]
    )
    return {
        entry.recurring_payment_id: entry
        for entry in entries
        if entry.recurring_payment_id is not None
    }


async def undo_payment(
    session: AsyncSession,
    user: User,
    clock: Clock,
    store: ReceiptStore,
    payment_id: uuid.UUID,
    transaction_id: uuid.UUID,
) -> RecurringPayment:
    """Delete the transaction of the latest paid occurrence and make that occurrence due again.

    Only the latest one: an earlier occurrence would be followed by ones that are already paid."""
    payment = await _get_or_404(session, user, payment_id)
    entry = (await list_last_payments(session, user, [payment])).get(payment.id)
    if entry is None or entry.id != transaction_id:
        raise NotLastPaymentError
    assert entry.occurrence_date is not None  # set on every linked transaction
    await transactions_repository.delete_entry(session, entry, store)

    # The schedule may have changed since, so find the occurrence on today's schedule, and never
    # move past one that is already due.
    due_again = next_due_on_or_after(_schedule(payment), entry.occurrence_date)
    if payment.next_due_date is not None and due_again is not None:
        due_again = min(due_again, payment.next_due_date)
    _set_next_due(payment, due_again)
    if due_again is not None and due_again <= _today(user, clock):
        # Otherwise the recurring job would post it again within minutes.
        payment.auto_post = False
    return await _save(session, payment)


# --- upcoming ---------------------------------------------------------------------------------


@dataclass(frozen=True)
class UpcomingOccurrence:
    payment: RecurringPayment
    due_date: date
    #: Fell due before today and is still unpaid.
    is_overdue: bool


@dataclass(frozen=True)
class CurrencyTotal:
    currency: str
    expense_minor: int
    income_minor: int


@dataclass(frozen=True)
class Upcoming:
    """Unpaid occurrences up to `end_date` (overdue ones, then today onwards) and their totals."""

    start_date: date
    end_date: date
    occurrences: list[UpcomingOccurrence]
    totals: list[CurrencyTotal]


def _unpaid_occurrences(payment: RecurringPayment, last_day: date) -> Iterator[date]:
    """Every occurrence from the one due now (`next_due_date`, maybe overdue) to `last_day`."""
    assert payment.next_due_date is not None  # only ended payments have none
    return iter_occurrences(_schedule(payment), payment.next_due_date, last_day)


def _totals(occurrences: list[UpcomingOccurrence]) -> list[CurrencyTotal]:
    """Sums per currency (no conversion), split into expense and income, by currency code."""
    sums: dict[str, dict[RecurringType, int]] = defaultdict(lambda: dict.fromkeys(RecurringType, 0))
    for item in occurrences:
        sums[item.payment.currency][item.payment.type] += item.payment.amount_minor
    return [
        CurrencyTotal(
            currency=currency,
            expense_minor=by_type[RecurringType.EXPENSE],
            income_minor=by_type[RecurringType.INCOME],
        )
        for currency, by_type in sorted(sums.items())
    ]


async def list_upcoming(session: AsyncSession, user: User, clock: Clock, *, days: int) -> Upcoming:
    """Occurrences of active payments due from today through today + `days` - 1 (in the user's
    timezone), plus every overdue unpaid one, by date."""
    today = _today(user, clock)
    last_day = today + timedelta(days=days - 1)
    payments = await repository.list_active_payments_due_by(session, user.id, last_day)
    occurrences = [
        UpcomingOccurrence(payment=payment, due_date=due_date, is_overdue=due_date < today)
        for payment in payments
        for due_date in _unpaid_occurrences(payment, last_day)
    ]
    occurrences.sort(key=lambda item: (item.due_date, item.payment.name, item.payment.id))
    return Upcoming(
        start_date=today, end_date=last_day, occurrences=occurrences, totals=_totals(occurrences)
    )
