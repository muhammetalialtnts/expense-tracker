"""What the subscriptions cost per month. Today is 2026-01-15 (UTC)."""

from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.exchange_rates.repository import add_rates
from tests.integration.conftest import Book, post_json
from tests.support.rates import rate

SUBSCRIPTIONS = "/api/v1/subscriptions"
SUMMARY = f"{SUBSCRIPTIONS}/summary"
RECURRING = "/api/v1/recurring"
NOTHING: dict[str, Any] = {"totals": [], "subscriptions": [], "conversion": None}


@pytest.fixture
async def lira(ada: AsyncClient) -> str:
    account = {"name": "Card", "type": "bank", "currency": "TRY"}
    return str((await post_json(ada, "/api/v1/accounts", account))["id"])


async def subscribe(
    client: AsyncClient, account_id: str, name: str, category: str, amount: int, **extra: Any
) -> dict[str, Any]:
    body = {
        "name": name,
        "category": category,
        "account_id": account_id,
        "amount_minor": amount,
        "start_date": "2026-01-20",
        **extra,
    }
    return await post_json(client, SUBSCRIPTIONS, body)


async def get_summary(client: AsyncClient, **params: Any) -> dict[str, Any]:
    response = await client.get(SUMMARY, params=params)
    assert response.status_code == HTTPStatus.OK, response.text
    body: dict[str, Any] = response.json()
    return body


async def test_totals_convert_every_schedule_to_a_month(ada: AsyncClient, lira: str) -> None:
    spotify = await subscribe(ada, lira, "Spotify", "music", 11_500)
    disney = await subscribe(ada, lira, "Disney+", "streaming", 449_900, frequency="yearly")
    netflix = await subscribe(ada, lira, "Netflix", "streaming", 25_999)

    body = await get_summary(ada)

    assert body["totals"] == [
        {
            "currency": "TRY",
            "monthly_minor": 37_492 + 25_999 + 11_500,
            "yearly_minor": 449_900 + 12 * 25_999 + 12 * 11_500,
            "subscription_count": 3,
            "categories": [
                {"category_id": netflix["category_id"], "monthly_minor": 37_492 + 25_999},
                {"category_id": spotify["category_id"], "monthly_minor": 11_500},
            ],
        }
    ]
    assert body["subscriptions"] == [
        {
            "recurring_payment_id": payment["id"],
            "monthly_minor": monthly,
            "yearly_minor": yearly,
        }
        for payment, monthly, yearly in (
            (disney, 37_492, 449_900),
            (netflix, 25_999, 311_988),
            (spotify, 11_500, 138_000),
        )
    ]


async def test_currencies_are_kept_apart(ada: AsyncClient, lira: str, book: Book) -> None:
    await subscribe(ada, lira, "Netflix", "streaming", 25_999)
    await subscribe(ada, book.euro, "Figma", "other", 1_500)

    totals = (await get_summary(ada))["totals"]

    assert [(total["currency"], total["monthly_minor"]) for total in totals] == [
        ("EUR", 1_500),
        ("TRY", 25_999),
    ]


async def test_one_total_in_the_default_currency(
    ada: AsyncClient, lira: str, book: Book, db_session: AsyncSession
) -> None:
    await add_rates(
        db_session,
        [
            rate("EUR", "2026-01-13", "90"),
            rate("EUR", "2026-01-14", "44"),
            rate("USD", "2026-01-14", "40"),
        ],
    )
    await db_session.commit()
    real = {"name": "Reais", "type": "cash", "currency": "BRL"}
    real_id = (await post_json(ada, "/api/v1/accounts", real))["id"]
    await subscribe(ada, lira, "Netflix", "streaming", 24_000)
    await subscribe(ada, book.euro, "Figma", "other", 1_500)
    await subscribe(ada, book.wallet, "iCloud", "other", 299)
    await subscribe(ada, real_id, "Globoplay", "streaming", 2_290)

    body = await get_summary(ada, convert=True)

    (total,) = body["totals"]
    assert total["currency"] == "USD"
    assert total["monthly_minor"] == 600 + 1_650 + 299
    assert total["yearly_minor"] == 12 * (600 + 1_650 + 299)
    assert total["subscription_count"] == 3
    assert sum(item["monthly_minor"] for item in total["categories"]) == total["monthly_minor"]
    assert body["conversion"] == {"rate_date": "2026-01-14", "missing_currencies": ["BRL"]}
    # The subscriptions themselves keep their original amounts.
    assert {item["monthly_minor"] for item in body["subscriptions"]} == {24_000, 1_500, 299, 2_290}


async def test_without_rates_only_the_default_currency_is_totalled(
    ada: AsyncClient, lira: str, book: Book
) -> None:
    await subscribe(ada, lira, "Netflix", "streaming", 24_000)
    assert (await get_summary(ada, convert=True))["totals"] == []

    await subscribe(ada, book.wallet, "iCloud", "other", 299)
    body = await get_summary(ada, convert=True)

    assert [total["monthly_minor"] for total in body["totals"]] == [299]
    assert body["conversion"] == {"rate_date": None, "missing_currencies": ["TRY"]}


async def test_paused_ones_are_listed_last_but_not_counted(ada: AsyncClient, lira: str) -> None:
    netflix = await subscribe(ada, lira, "Netflix", "streaming", 25_999)
    spotify = await subscribe(ada, lira, "Spotify", "music", 11_500)
    await ada.post(f"{RECURRING}/{netflix['id']}/pause")

    body = await get_summary(ada)

    assert [total["monthly_minor"] for total in body["totals"]] == [11_500]
    assert [item["recurring_payment_id"] for item in body["subscriptions"]] == [
        spotify["id"],
        netflix["id"],
    ]


async def test_ended_ones_and_other_recurring_payments_are_left_out(
    ada: AsyncClient, lira: str
) -> None:
    gym = await subscribe(ada, lira, "Gym", "other", 90_000, start_date="2026-01-15")
    await ada.patch(f"{RECURRING}/{gym['id']}", json={"end_date": "2026-01-15"})
    paid = await post_json(ada, f"{RECURRING}/{gym['id']}/pay", {})
    assert paid["recurring_payment"]["status"] == "ended"
    rent = {
        "name": "Rent",
        "type": "expense",
        "account_id": lira,
        "category_id": gym["category_id"],
        "amount_minor": 1_200_000,
        "frequency": "monthly",
        "start_date": "2026-02-01",
    }
    await post_json(ada, RECURRING, rent)

    assert await get_summary(ada) == NOTHING


async def test_another_users_subscriptions_are_not_shown(
    ada: AsyncClient, bob: AsyncClient, lira: str
) -> None:
    await subscribe(ada, lira, "Netflix", "streaming", 25_999)

    assert await get_summary(bob) == NOTHING


async def test_signing_in_is_required(client: AsyncClient) -> None:
    assert (await client.get(SUMMARY)).status_code == HTTPStatus.UNAUTHORIZED
