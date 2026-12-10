"""Statistics for the signed-in user over a date range, in one currency (there is no FX).

The range defaults to the current month in the user's timezone, the currency to the user's
default currency.
"""

import uuid
from dataclasses import dataclass

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.domain.dates import month_end, month_start, parse_timezone, today_in
from app.domain.stats import InvalidPeriodError, Period
from app.models import CategoryKind, User
from app.modules.accounts.errors import AccountNotFoundError
from app.modules.stats import repository
from app.modules.stats.errors import InvalidStatsQueryError
from app.modules.stats.repository import BalancePoint, BucketTotals, CategoryTotalRow, Totals
from app.modules.stats.schemas import StatsFilters, StatsInterval


@dataclass(frozen=True)
class StatsScope:
    period: Period
    currency: str


@dataclass(frozen=True)
class Summary:
    scope: StatsScope
    current: Totals
    previous_period: Period
    previous: Totals


def resolve_scope(user: User, clock: Clock, filters: StatsFilters) -> StatsScope:
    """Fill in the defaults; a missing end of the range defaults to the current month's."""
    today = today_in(parse_timezone(user.timezone), clock.now())
    try:
        period = Period(
            start=filters.date_from or month_start(today),
            end=filters.date_to or month_end(today),
        )
    except InvalidPeriodError as exc:
        raise InvalidStatsQueryError(str(exc)) from exc
    return StatsScope(period=period, currency=filters.currency or user.default_currency)


async def summary(session: AsyncSession, user: User, scope: StatsScope) -> Summary:
    try:
        previous_period = scope.period.previous()
    except InvalidPeriodError as exc:  # only before year 1, but never a 500
        raise InvalidStatsQueryError(str(exc)) from exc
    current, previous = await repository.period_totals(
        session, user.id, scope.currency, scope.period, previous_period
    )
    return Summary(scope, current, previous_period, previous)


async def by_category(
    session: AsyncSession, user: User, scope: StatsScope, kind: CategoryKind
) -> list[CategoryTotalRow]:
    return await repository.category_totals(session, user.id, scope.currency, scope.period, kind)


async def timeseries(
    session: AsyncSession, user: User, scope: StatsScope, interval: StatsInterval
) -> list[BucketTotals]:
    return await repository.timeseries(session, user.id, scope.currency, scope.period, interval)


async def balance_history(
    session: AsyncSession,
    user: User,
    scope: StatsScope,
    *,
    account_id: uuid.UUID | None,
    currency_given: bool,
) -> tuple[StatsScope, list[BalancePoint]]:
    """For one account the currency is the account's own; asking for another one is an error."""
    if account_id is not None:
        account_currency = await repository.account_currency(session, user.id, account_id)
        if account_currency is None:
            raise AccountNotFoundError
        if currency_given and scope.currency != account_currency:
            raise InvalidStatsQueryError(f"The account's currency is {account_currency}")
        scope = StatsScope(period=scope.period, currency=account_currency)
    points = await repository.balance_history(
        session, user.id, scope.period, currency=scope.currency, account_id=account_id
    )
    return scope, points
