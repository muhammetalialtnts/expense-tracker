"""The catalogue and adding subscriptions. Today is 2026-01-15 (UTC)."""

import uuid
from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient

from tests.integration.conftest import Book, post_json

SUBSCRIPTIONS = "/api/v1/subscriptions"
CATEGORIES = "/api/v1/categories"


@pytest.fixture
async def lira(ada: AsyncClient) -> str:
    account = {"name": "Card", "type": "bank", "currency": "TRY"}
    return str((await post_json(ada, "/api/v1/accounts", account))["id"])


def spotify(account_id: str, **overrides: Any) -> dict[str, Any]:
    return {
        "name": "Spotify Individual",
        "service_id": "spotify",
        "plan_id": "individual",
        "account_id": account_id,
        "amount_minor": 11_500,
        "start_date": "2026-01-20",
        **overrides,
    }


async def expense_categories(client: AsyncClient) -> dict[str, dict[str, Any]]:
    response = await client.get(CATEGORIES, params={"kind": "expense", "page_size": 100})
    return {item["id"]: item for item in response.json()["data"]}


async def test_the_catalogue_lists_services_with_dated_prices(ada: AsyncClient) -> None:
    response = await ada.get(f"{SUBSCRIPTIONS}/catalogue")

    assert response.status_code == HTTPStatus.OK
    body = response.json()
    assert body["currency"] == "TRY"
    netflix = next(item for item in body["services"] if item["id"] == "netflix")
    assert netflix["category"] == "streaming"
    assert netflix["prices_checked_on"] == "2026-12-12"
    assert netflix["plans"][0] == {
        "id": "basic",
        "name": {"en": "Basic", "tr": "Temel"},
        "amount_minor": 25_999,
        "frequency": "monthly",
        "interval": 1,
    }
    assert {item["key"] for item in body["categories"]} >= {"streaming", "music", "other"}


async def test_adding_a_plan_creates_the_payment_in_the_sign_up_category(
    ada: AsyncClient, lira: str
) -> None:
    before = await expense_categories(ada)

    payment = await post_json(ada, SUBSCRIPTIONS, spotify(lira, language="tr", auto_post=True))

    assert payment["name"] == "Spotify Individual"
    assert payment["type"] == "expense"
    assert payment["payee"] == "Spotify"
    assert (payment["amount_minor"], payment["currency"]) == (11_500, "TRY")
    assert (payment["frequency"], payment["interval"]) == ("monthly", 1)
    assert payment["next_due_date"] == "2026-01-20"
    assert payment["auto_post"] is True
    assert payment["is_subscription"] is True
    assert payment["catalogue_service_id"] == "spotify"
    assert payment["catalogue_plan_id"] == "individual"
    # Sign-up made the category in English; the payment's language does not add another.
    assert await expense_categories(ada) == before
    category = before[payment["category_id"]]
    assert (category["name"], category["icon"]) == ("Music", "music")


async def test_its_transactions_show_under_the_category_in_the_stats(
    ada: AsyncClient, lira: str
) -> None:
    payment = await post_json(ada, SUBSCRIPTIONS, spotify(lira))
    await post_json(ada, f"/api/v1/recurring/{payment['id']}/pay", {})

    stats = await ada.get(
        "/api/v1/stats/by-category",
        params={"date_from": "2026-01-01", "date_to": "2026-01-31", "currency": "TRY"},
    )

    assert stats.status_code == HTTPStatus.OK, stats.text
    assert payment["category_id"] in stats.text
    assert "11500" in stats.text


async def test_a_missing_category_is_created_in_the_payments_language(
    ada: AsyncClient, lira: str
) -> None:
    music = next(c for c in (await expense_categories(ada)).values() if c["name"] == "Music")
    assert (await ada.delete(f"{CATEGORIES}/{music['id']}")).status_code == HTTPStatus.NO_CONTENT

    payment = await post_json(ada, SUBSCRIPTIONS, spotify(lira, language="tr"))

    category = (await expense_categories(ada))[payment["category_id"]]
    assert (category["name"], category["icon"]) == ("Müzik", "music")


async def test_the_category_is_reused_in_either_language(ada: AsyncClient, lira: str) -> None:
    first = await post_json(ada, SUBSCRIPTIONS, spotify(lira, language="tr"))
    second = await post_json(
        ada,
        SUBSCRIPTIONS,
        spotify(lira, name="Apple Music", service_id="apple-music", language="en"),
    )

    assert second["category_id"] == first["category_id"]


async def test_a_category_of_the_users_own_is_matched_ignoring_case(
    ada: AsyncClient, lira: str
) -> None:
    music = next(c for c in (await expense_categories(ada)).values() if c["name"] == "Music")
    renamed = await ada.patch(f"{CATEGORIES}/{music['id']}", json={"name": "MUSIC"})
    assert renamed.status_code == HTTPStatus.OK
    own = renamed.json()

    payment = await post_json(ada, SUBSCRIPTIONS, spotify(lira))

    assert payment["category_id"] == own["id"]


async def test_a_custom_service_with_another_schedule(ada: AsyncClient, lira: str) -> None:
    body = {
        "name": "Gym",
        "category": "other",
        "account_id": lira,
        "amount_minor": 900_000,
        "frequency": "yearly",
        "start_date": "2026-02-01",
    }

    payment = await post_json(ada, SUBSCRIPTIONS, body)

    assert payment["frequency"] == "yearly"
    assert payment["payee"] == "Gym"
    assert payment["is_subscription"] is True
    assert payment["catalogue_service_id"] is None
    # The default category every user has.
    assert (await expense_categories(ada))[payment["category_id"]]["name"] == "Subscriptions"


@pytest.mark.parametrize(
    "overrides",
    [
        {"service_id": "myspace"},
        {"plan_id": "gold"},
        {"account_id": str(uuid.uuid4())},
        {"service_id": None},
        {"plan_id": None},
        {"category": "music"},
        {"service_id": None, "plan_id": None},
        {"amount_minor": 0},
        {"language": "de"},
        {"name": " "},
    ],
)
async def test_invalid_subscriptions_are_rejected_and_leave_nothing_behind(
    ada: AsyncClient, lira: str, overrides: dict[str, Any]
) -> None:
    before = await expense_categories(ada)

    response = await ada.post(SUBSCRIPTIONS, json={**spotify(lira), **overrides})

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert await expense_categories(ada) == before


async def test_another_users_account_cannot_be_used(
    ada: AsyncClient, bob: AsyncClient, book: Book
) -> None:
    response = await bob.post(SUBSCRIPTIONS, json=spotify(book.bank))

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert (await bob.get("/api/v1/recurring")).json()["data"] == []


async def test_signing_in_is_required(client: AsyncClient) -> None:
    assert (await client.get(f"{SUBSCRIPTIONS}/catalogue")).status_code == HTTPStatus.UNAUTHORIZED
    response = await client.post(SUBSCRIPTIONS, json=spotify(str(uuid.uuid4())))
    assert response.status_code == HTTPStatus.UNAUTHORIZED


async def test_a_subscription_after_a_turkish_sign_up_reuses_the_category(
    client: AsyncClient,
) -> None:
    await client.post(
        "/api/v1/auth/register",
        json={
            "email": "eda@example.com",
            "password": "correct horse battery",
            "name": "Eda",
            "language": "tr",
        },
    )
    account = {"name": "Kart", "type": "bank", "currency": "TRY"}
    lira_id = str((await post_json(client, "/api/v1/accounts", account))["id"])
    before = await expense_categories(client)

    payment = await post_json(client, SUBSCRIPTIONS, spotify(lira_id, language="en"))

    assert await expense_categories(client) == before
    assert before[payment["category_id"]]["name"] == "Müzik"
