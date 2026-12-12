"""Client for EVDS, the data service of the Central Bank of the Republic of Türkiye (TCMB).

It publishes the bank's indicative buying rates on working days, around 15:30 in Istanbul. Days
without a rate come back as `null`.
"""

from collections.abc import Iterator
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation
from typing import Any

import httpx

BASE_URL = "https://evds3.tcmb.gov.tr/igmevdsms-dis/"
REQUEST_TIMEOUT_SECONDS = 30.0
#: EVDS returns at most 1000 days and silently drops the oldest ones, so ask for less at a time.
MAX_DAYS_PER_REQUEST = 365
_DATE_FORMAT = "%d-%m-%Y"

#: The app's currencies that EVDS publishes, and how many units its rate is for. It has no rate
#: for the others (BHD, BRL, CLP, CZK, INR, JOD, MXN, NZD, OMR, PLN, SGD, TND, VND, ZAR).
UNITS_PER_RATE: dict[str, int] = {
    "AED": 1,
    "AUD": 1,
    "CAD": 1,
    "CHF": 1,
    "CNY": 1,
    "DKK": 1,
    "EUR": 1,
    "GBP": 1,
    "JPY": 100,
    "KRW": 1,
    "KWD": 1,
    "NOK": 1,
    "SAR": 1,
    "SEK": 1,
    "USD": 1,
}


class RateSourceError(Exception):
    """EVDS could not be reached, refused the request or sent something unexpected."""


@dataclass(frozen=True)
class DailyRate:
    currency: str
    rate_date: date
    lira_per_unit: Decimal


def _windows(start: date, end: date) -> Iterator[tuple[date, date]]:
    while start <= end:
        last = min(start + timedelta(days=MAX_DAYS_PER_REQUEST - 1), end)
        yield start, last
        start = last + timedelta(days=1)


def _path(start: date, end: date) -> str:
    # EVDS takes its parameters in the path, without a "?".
    series = "-".join(f"TP.DK.{currency}.A" for currency in UNITS_PER_RATE)
    return (
        f"series={series}&startDate={start.strftime(_DATE_FORMAT)}"
        f"&endDate={end.strftime(_DATE_FORMAT)}&type=json"
    )


# `Any`: untyped JSON from outside; whatever doesn't fit becomes a RateSourceError in fetch_rates.
def _parse_day(item: dict[str, Any]) -> Iterator[DailyRate]:
    day = datetime.strptime(item["Tarih"], _DATE_FORMAT).date()
    for currency, units in UNITS_PER_RATE.items():
        value = item[f"TP_DK_{currency}_A"]
        if value is not None:
            yield DailyRate(currency, day, Decimal(str(value)) / units)


async def fetch_rates(
    client: httpx.AsyncClient, api_key: str, start: date, end: date
) -> list[DailyRate]:
    """Every published rate from `start` to `end`, both included."""
    rates: list[DailyRate] = []
    for first, last in _windows(start, end):
        try:
            response = await client.get(
                BASE_URL + _path(first, last),
                headers={"key": api_key},
                timeout=REQUEST_TIMEOUT_SECONDS,
            )
            response.raise_for_status()
            for item in response.json()["items"]:
                rates.extend(_parse_day(item))
        except httpx.HTTPError as exc:
            raise RateSourceError(f"EVDS request failed: {exc!r}") from exc
        except (ValueError, KeyError, TypeError, InvalidOperation) as exc:
            raise RateSourceError(f"Unexpected EVDS response: {exc!r}") from exc
    return rates
