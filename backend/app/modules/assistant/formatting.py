"""How facts are written for the model: amounts are ready decimal strings with their currency,
because the model must not calculate them."""

from datetime import date

from app.domain.money import format_minor_units
from app.domain.stats import Period


def money(amount_minor: int, currency: str) -> str:
    """For example `"12.50 USD"` or `"-3.00 USD"`."""
    return f"{format_minor_units(amount_minor, currency)} {currency}"


def period_facts(period: Period) -> dict[str, str]:
    return {"from": period.start.isoformat(), "to": period.end.isoformat()}


def month_label(day: date) -> str:
    return f"{day.year:04d}-{day.month:02d}"


def whole_percent(part: int, whole: int) -> int | None:
    """`part` as a whole percent of `whole`, rounded half up; `None` when there is no whole."""
    if whole <= 0:
        return None
    return (part * 100 + whole // 2) // whole
