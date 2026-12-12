from typing import Annotated

from fastapi import APIRouter, Query

from app.core.clock import ClockDep
from app.core.db import DbSession
from app.core.openapi import NOT_FOUND, UNAUTHORIZED, UNPROCESSABLE
from app.domain.stats import percent_change
from app.modules.auth.dependencies import CurrentUser
from app.modules.exchange_rates.schemas import ConversionRead
from app.modules.exchange_rates.service import Conversion
from app.modules.stats import service
from app.modules.stats.repository import Totals
from app.modules.stats.schemas import (
    BalanceHistoryFilters,
    BalanceHistoryRead,
    BalancePoint,
    ByCategoryFilters,
    ByCategoryRead,
    CategoryTotal,
    PeriodTotals,
    StatsFilters,
    SummaryRead,
    TimeseriesFilters,
    TimeseriesPoint,
    TimeseriesRead,
    TotalsChange,
)
from app.modules.stats.service import StatsScope

router = APIRouter(prefix="/stats", tags=["stats"])

_RESPONSES = {**UNAUTHORIZED, **UNPROCESSABLE}


def _scope_fields(scope: StatsScope, conversion: Conversion | None) -> dict[str, object]:
    return {
        "date_from": scope.period.start,
        "date_to": scope.period.end,
        "currency": scope.currency,
        "conversion": ConversionRead.model_validate(conversion) if conversion else None,
    }


def _net(totals: Totals) -> int:
    return totals.income_minor - totals.expense_minor


def _change(current: Totals, previous: Totals) -> TotalsChange:
    return TotalsChange(
        income_minor=current.income_minor - previous.income_minor,
        expense_minor=current.expense_minor - previous.expense_minor,
        net_minor=_net(current) - _net(previous),
        income_percent=percent_change(current.income_minor, previous.income_minor),
        expense_percent=percent_change(current.expense_minor, previous.expense_minor),
        net_percent=percent_change(_net(current), _net(previous)),
    )


@router.get("/summary", response_model=SummaryRead, responses=_RESPONSES)
async def get_summary(
    user: CurrentUser,
    session: DbSession,
    clock: ClockDep,
    filters: Annotated[StatsFilters, Query()],
) -> SummaryRead:
    """Income, expense and net (transfers excluded), compared with the previous period of the
    same length (e.g. 1 to 31 March against 29 January to 28 February)."""
    result = await service.summary(session, user, service.resolve_scope(user, clock, filters))
    previous = result.previous
    conversion = await service.conversion(
        session, user, result.scope, start=result.previous_period.start
    )
    return SummaryRead.model_validate(
        {
            **_scope_fields(result.scope, conversion),
            "income_minor": result.current.income_minor,
            "expense_minor": result.current.expense_minor,
            "net_minor": _net(result.current),
            "previous": PeriodTotals(
                date_from=result.previous_period.start,
                date_to=result.previous_period.end,
                income_minor=previous.income_minor,
                expense_minor=previous.expense_minor,
                net_minor=_net(previous),
            ),
            "change": _change(result.current, previous),
        }
    )


@router.get("/by-category", response_model=ByCategoryRead, responses=_RESPONSES)
async def get_by_category(
    user: CurrentUser,
    session: DbSession,
    clock: ClockDep,
    filters: Annotated[ByCategoryFilters, Query()],
) -> ByCategoryRead:
    """Totals per top-level category of one kind; subcategories count toward their parent."""
    scope = service.resolve_scope(user, clock, filters)
    rows = await service.by_category(session, user, scope, filters.kind)
    categories = [CategoryTotal.model_validate(row, from_attributes=True) for row in rows]
    return ByCategoryRead.model_validate(
        {
            **_scope_fields(scope, await service.conversion(session, user, scope)),
            "kind": filters.kind,
            "total_minor": sum(category.total_minor for category in categories),
            "categories": categories,
        }
    )


@router.get("/timeseries", response_model=TimeseriesRead, responses=_RESPONSES)
async def get_timeseries(
    user: CurrentUser,
    session: DbSession,
    clock: ClockDep,
    filters: Annotated[TimeseriesFilters, Query()],
) -> TimeseriesRead:
    """Income and expense per day, week (from Monday) or month; empty buckets are zeros."""
    scope = service.resolve_scope(user, clock, filters)
    buckets = await service.timeseries(session, user, scope, filters.interval)
    points = [
        TimeseriesPoint(
            period_start=bucket.period_start,
            income_minor=bucket.income_minor,
            expense_minor=bucket.expense_minor,
            net_minor=bucket.income_minor - bucket.expense_minor,
        )
        for bucket in buckets
    ]
    return TimeseriesRead.model_validate(
        {
            **_scope_fields(scope, await service.conversion(session, user, scope)),
            "interval": filters.interval,
            "points": points,
        }
    )


@router.get(
    "/balance-history",
    response_model=BalanceHistoryRead,
    responses={**_RESPONSES, **NOT_FOUND},
)
async def get_balance_history(
    user: CurrentUser,
    session: DbSession,
    clock: ClockDep,
    filters: Annotated[BalanceHistoryFilters, Query()],
) -> BalanceHistoryRead:
    """End-of-day balance for each day (opening balance plus every transaction, transfers
    included), for one account or the total of all accounts in the currency. With `convert`, the
    total of all accounts, each balance at the rate of the day."""
    scope, points, conversion = await service.balance_history(
        session,
        user,
        service.resolve_scope(user, clock, filters),
        account_id=filters.account_id,
        currency_given=filters.currency is not None,
    )
    return BalanceHistoryRead.model_validate(
        {
            **_scope_fields(scope, conversion),
            "account_id": filters.account_id,
            "points": [BalancePoint(day=p.day, balance_minor=p.balance_minor) for p in points],
        }
    )
