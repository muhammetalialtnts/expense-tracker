"""Statistics for the signed-in user over a date range, in one currency.

The range defaults to the current month in the user's timezone, the currency to the user's
default currency. Amounts in other currencies are left out, or converted if asked for.
"""

import uuid
from dataclasses import dataclass
from datetime import date, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.domain.dates import month_end, month_start, parse_timezone, today_in
from app.domain.stats import InvalidPeriodError, Period
from app.models import CategoryKind, User
from app.modules.accounts.errors import AccountNotFoundError
from app.modules.exchange_rates import repository as exchange_rates
from app.modules.exchange_rates.service import Conversion
from app.modules.stats import repository
from app.modules.stats.errors import InvalidStatsQueryError
from app.modules.stats.repository import (
    Amounts,
    BalancePoint,
    BucketTotals,
    CategoryTotalRow,
    Totals,
)
from app.modules.stats.schemas import StatsFilters, StatsInterval


@dataclass(frozen=True)
class StatsScope:
    period: Period
    amounts: Amounts

    @property
    def currency(self) -> str:
        return self.amounts.currency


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
    amounts = Amounts(currency=filters.currency or user.default_currency, convert=filters.convert)
    return StatsScope(period=period, amounts=amounts)


async def conversion(
    session: AsyncSession, user: User, scope: StatsScope, *, start: date | None = None
) -> Conversion | None:
    """The rates behind a response's income and expenses; `None` if nothing was converted.

    `start` is for a response that also covers days before the scope's period."""
    if not scope.amounts.convert:
        return None
    end = scope.period.end
    return Conversion(
        rate_date=await exchange_rates.latest_rate_date(session, end),
        missing_currencies=await repository.unconverted_currencies(
            session, user.id, scope.amounts, start or scope.period.start, end
        ),
    )


async def summary(session: AsyncSession, user: User, scope: StatsScope) -> Summary:
    try:
        previous_period = scope.period.previous()
    except InvalidPeriodError as exc:  # only before year 1, but never a 500
        raise InvalidStatsQueryError(str(exc)) from exc
    current, previous = await repository.period_totals(
        session, user.id, scope.amounts, scope.period, previous_period
    )
    return Summary(scope, current, previous_period, previous)


async def by_category(
    session: AsyncSession, user: User, scope: StatsScope, kind: CategoryKind
) -> list[CategoryTotalRow]:
    return await repository.category_totals(session, user.id, scope.amounts, scope.period, kind)


async def timeseries(
    session: AsyncSession, user: User, scope: StatsScope, interval: StatsInterval
) -> list[BucketTotals]:
    return await repository.timeseries(session, user.id, scope.amounts, scope.period, interval)


async def _converted_balance_history(
    session: AsyncSession, user: User, scope: StatsScope
) -> tuple[list[BalancePoint], Conversion]:
    """The total of all accounts, each currency at the rate of the day. A currency without a rate
    on some day is left out on every day, or the total would jump when its rates begin."""
    start, end = scope.period.start, scope.period.end
    totals = [0] * ((end - start).days + 1)
    missing = []
    for source in await repository.account_currencies(session, user.id):
        balances = await repository.converted_balance_history(
            session, user.id, scope.period, source=source, target=scope.currency
        )
        known = [balance for balance in balances if balance is not None]
        if len(known) < len(balances):
            missing.append(source)
            continue
        totals = [total + balance for total, balance in zip(totals, known, strict=True)]
    points = [
        BalancePoint(day=start + timedelta(days=index), balance_minor=total)
        for index, total in enumerate(totals)
    ]
    rate_date = await exchange_rates.latest_rate_date(session, end)
    return points, Conversion(rate_date=rate_date, missing_currencies=missing)


async def balance_history(
    session: AsyncSession,
    user: User,
    scope: StatsScope,
    *,
    account_id: uuid.UUID | None,
    currency_given: bool,
) -> tuple[StatsScope, list[BalancePoint], Conversion | None]:
    """For one account the currency is the account's own; asking for another one, or to convert
    it, is an error."""
    if scope.amounts.convert:
        if account_id is not None:
            raise InvalidStatsQueryError("One account's balance is only shown in its own currency")
        return scope, *await _converted_balance_history(session, user, scope)
    if account_id is not None:
        account_currency = await repository.account_currency(session, user.id, account_id)
        if account_currency is None:
            raise AccountNotFoundError
        if currency_given and scope.currency != account_currency:
            raise InvalidStatsQueryError(f"The account's currency is {account_currency}")
        scope = StatsScope(period=scope.period, amounts=Amounts(currency=account_currency))
    points = await repository.balance_history(
        session, user.id, scope.period, currency=scope.currency, account_id=account_id
    )
    return scope, points, None
