"""What other people in the user's households did that concerns the user.

It holds only what members may see of each other: names, shared expenses and payments."""

from datetime import timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.domain.dates import parse_timezone
from app.models import NotificationKind, User
from app.modules.households import news_repository as news
from app.modules.notifications.repository import NewNotification

#: Older expenses and arrivals are history, not news. Payments that still wait always notify.
NEWS_WINDOW = timedelta(days=30)


async def find_household_events(
    session: AsyncSession, user: User, clock: Clock
) -> list[NewNotification]:
    since = clock.now() - NEWS_WINDOW
    return [
        *await _payment_events(session, user),
        *[
            _expense_event(shared)
            for shared in await news.list_expenses_shared_with(session, user.id, since=since)
        ],
        *[
            _joined_event(arrival, user)
            for arrival in await news.list_arrivals(session, user.id, since=since)
        ],
    ]


async def _payment_events(session: AsyncSession, user: User) -> list[NewNotification]:
    """Payments someone else recorded that the user doesn't have in an account yet."""
    events = []
    for waiting in await news.list_waiting_payments(session, user.id):
        settlement = waiting.settlement
        kind = (
            NotificationKind.HOUSEHOLD_PAYMENT_RECEIVED
            if waiting.is_receiver
            else NotificationKind.HOUSEHOLD_PAYMENT_SENT
        )
        events.append(
            NewNotification(
                event_key=f"{kind}:{settlement.id}",
                kind=kind,
                household_id=settlement.household_id,
                household_settlement_id=settlement.id,
                subject=waiting.household_name,
                actor_name=waiting.other_name,
                amount_minor=settlement.amount_minor,
                currency=settlement.currency,
                event_date=settlement.occurred_on,
            )
        )
    return events


def _expense_event(shared: news.SharedWithUser) -> NewNotification:
    expense = shared.expense
    kind = NotificationKind.HOUSEHOLD_EXPENSE_SHARED
    return NewNotification(
        event_key=f"{kind}:{expense.id}",
        kind=kind,
        household_id=expense.household_id,
        shared_expense_id=expense.id,
        subject=expense.description,
        actor_name=shared.payer_name,
        amount_minor=shared.share_minor,
        limit_minor=expense.amount_minor,
        currency=expense.currency,
        event_date=expense.occurred_on,
    )


def _joined_event(arrival: news.Arrival, user: User) -> NewNotification:
    kind = NotificationKind.HOUSEHOLD_MEMBER_JOINED
    member = arrival.member
    return NewNotification(
        event_key=f"{kind}:{member.id}",
        kind=kind,
        household_id=member.household_id,
        subject=arrival.household_name,
        actor_name=member.display_name,
        event_date=member.joined_at.astimezone(parse_timezone(user.timezone)).date(),
    )
