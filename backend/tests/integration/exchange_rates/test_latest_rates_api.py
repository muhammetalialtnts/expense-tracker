"""`GET /exchange-rates/latest`. Today is 2026-01-15 (UTC); Ada's default currency is USD."""

from decimal import Decimal
from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.exchange_rates.repository import add_rates
from tests.support.rates import rate

LATEST = "/api/v1/exchange-rates/latest"


@pytest.fixture
async def rates(db_session: AsyncSession) -> None:
    await add_rates(
        db_session,
        [
            rate("USD", "2026-01-13", "30"),
            rate("USD", "2026-01-14", "40"),
            rate("EUR", "2026-01-14", "44"),
            rate("AED", "2026-01-14", "10"),
            rate("USD", "2026-01-16", "99"),  # tomorrow
        ],
    )
    await db_session.commit()


async def get_latest(client: AsyncClient) -> dict[str, Any]:
    response = await client.get(LATEST)
    assert response.status_code == HTTPStatus.OK, response.text
    body: dict[str, Any] = response.json()
    return body


@pytest.mark.usefixtures("rates")
async def test_rates_are_in_the_default_currency(ada: AsyncClient) -> None:
    assert await get_latest(ada) == {
        "base_currency": "USD",
        "rate_date": "2026-01-14",
        "rates": [
            {"currency": "EUR", "rate": "1.1"},
            {"currency": "TRY", "rate": "0.025"},
            {"currency": "AED", "rate": "0.25"},
        ],
    }


@pytest.mark.usefixtures("rates")
async def test_another_default_currency_changes_the_rates(ada: AsyncClient) -> None:
    await ada.patch("/api/v1/me", json={"default_currency": "TRY"})

    body = await get_latest(ada)

    assert body["base_currency"] == "TRY"
    assert [item["currency"] for item in body["rates"]] == ["USD", "EUR", "AED"]
    assert Decimal(body["rates"][0]["rate"]) == 40


@pytest.mark.usefixtures("rates")
async def test_a_default_currency_without_a_rate_gives_none(ada: AsyncClient) -> None:
    await ada.patch("/api/v1/me", json={"default_currency": "BRL"})

    assert await get_latest(ada) == {"base_currency": "BRL", "rate_date": None, "rates": []}


async def test_no_rates_yet(ada: AsyncClient) -> None:
    assert await get_latest(ada) == {"base_currency": "USD", "rate_date": None, "rates": []}


async def test_signing_in_is_required(client: AsyncClient) -> None:
    assert (await client.get(LATEST)).status_code == HTTPStatus.UNAUTHORIZED
