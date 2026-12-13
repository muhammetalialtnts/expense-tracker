"""Periods and currencies the statistics tools share."""

from datetime import date

from pydantic import Field

from app.domain.money import UnsupportedCurrencyError, normalize_currency
from app.domain.stats import InvalidPeriodError, Period
from app.modules.assistant.registry import ToolArgumentError, ToolContext
from app.modules.stats import repository as stats_repository
from app.modules.stats import service as stats_service
from app.modules.stats.repository import Amounts
from app.modules.stats.service import StatsScope

CURRENCY_FIELD = Field(
    default=None,
    description="A currency code such as USD. Leave it out for every currency the user has "
    "(each is reported on its own).",
)
CONVERT_FIELD = Field(
    default=False,
    description="True: convert everything into the user's default currency at the daily rates "
    "instead of reporting each currency on its own.",
)


def make_period(date_from: date, date_to: date) -> Period:
    try:
        return Period(start=date_from, end=date_to)
    except InvalidPeriodError as error:
        raise ToolArgumentError(str(error)) from error


async def amounts_to_report(
    context: ToolContext, currency: str | None, *, convert: bool
) -> list[Amounts]:
    """One `Amounts` per currency to report: amounts in different currencies are never added up,
    except when converting into the default currency was asked for."""
    if convert:
        return [Amounts(currency=context.user.default_currency, convert=True)]
    if currency is not None:
        try:
            return [Amounts(currency=normalize_currency(currency))]
        except UnsupportedCurrencyError as error:
            raise ToolArgumentError(f"Unsupported currency {currency!r}") from error
    currencies = await stats_repository.account_currencies(context.session, context.user.id)
    return [Amounts(currency=code) for code in currencies]


async def conversion_facts(
    context: ToolContext, amounts: Amounts, period: Period, *, start: date | None = None
) -> dict[str, object]:
    """What the model must say when amounts were converted: nothing for unconverted ones."""
    if not amounts.convert:
        return {}
    scope = StatsScope(period=period, amounts=amounts)
    conversion = await stats_service.conversion(context.session, context.user, scope, start=start)
    if conversion is None:
        return {}
    return {
        "converted_to": amounts.currency,
        "rates_of": (
            conversion.rate_date.isoformat() if conversion.rate_date is not None else None
        ),
        "left_out_for_missing_rates": conversion.missing_currencies,
    }
