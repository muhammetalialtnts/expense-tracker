"""The EVDS client against a fake transport: no test ever calls the real service."""

from collections.abc import Callable
from datetime import date
from decimal import Decimal
from typing import Any

import httpx
import pytest

from app.modules.exchange_rates.evds import (
    UNITS_PER_RATE,
    DailyRate,
    RateSourceError,
    fetch_rates,
)

KEY = "not-a-real-key"
FRIDAY, SATURDAY = date(2026, 12, 11), date(2026, 12, 12)


def day(text: str, **rates: str) -> dict[str, Any]:
    """One day as EVDS sends it: every requested series, `null` without a rate."""
    values = {f"TP_DK_{currency}_A": rates.get(currency) for currency in UNITS_PER_RATE}
    return {"Tarih": text, **values, "UNIXTIME": {"$numberLong": "1796936400"}}


async def fetch(
    handler: Callable[[httpx.Request], httpx.Response], start: date, end: date
) -> list[DailyRate]:
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        return await fetch_rates(client, KEY, start, end)


async def test_reads_rates_per_single_unit_and_skips_days_without_one() -> None:
    items = [day("11-12-2026", USD="51.00350000", JPY="31.58460000"), day("12-12-2026")]

    rates = await fetch(lambda _: httpx.Response(200, json={"items": items}), FRIDAY, SATURDAY)

    assert rates == [
        DailyRate("JPY", FRIDAY, Decimal("0.315846")),  # published per 100 yen
        DailyRate("USD", FRIDAY, Decimal("51.0035")),
    ]


async def test_sends_the_key_as_a_header_and_never_in_the_address() -> None:
    requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(200, json={"items": []})

    await fetch(handler, FRIDAY, SATURDAY)

    (request,) = requests
    assert request.headers["key"] == KEY
    assert KEY not in str(request.url)
    assert "startDate=11-12-2026&endDate=12-12-2026" in str(request.url)


async def test_long_ranges_are_split_without_gaps() -> None:
    ranges: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        ranges.append(str(request.url).split("&", 1)[1])
        return httpx.Response(200, json={"items": []})

    await fetch(handler, date(2025, 1, 1), date(2026, 1, 2))

    assert ranges == [
        "startDate=01-01-2025&endDate=31-12-2025&type=json",
        "startDate=01-01-2026&endDate=02-01-2026&type=json",
    ]


def _unreachable(request: httpx.Request) -> httpx.Response:
    raise httpx.ConnectError("no route", request=request)


@pytest.mark.parametrize(
    "handler",
    [
        _unreachable,
        lambda _: httpx.Response(401, text="Invalid API Key"),
        lambda _: httpx.Response(200, text="<html>moved</html>"),
        lambda _: httpx.Response(200, json=[]),
        lambda _: httpx.Response(200, json={"items": [{"Tarih": "11-12-2026"}]}),
        lambda _: httpx.Response(200, json={"items": [day("11-12-2026", USD="soon")]}),
    ],
    ids=["unreachable", "bad-key", "not-json", "not-an-object", "no-series", "not-a-number"],
)
async def test_failures_become_one_error_without_the_key(
    handler: Callable[[httpx.Request], httpx.Response],
) -> None:
    with pytest.raises(RateSourceError) as error:
        await fetch(handler, FRIDAY, SATURDAY)

    assert KEY not in str(error.value)
