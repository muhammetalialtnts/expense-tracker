from datetime import date
from decimal import Decimal

from app.modules.exchange_rates.evds import DailyRate


def rate(currency: str, day: str, lira_per_unit: str) -> DailyRate:
    return DailyRate(currency, date.fromisoformat(day), Decimal(lira_per_unit))
