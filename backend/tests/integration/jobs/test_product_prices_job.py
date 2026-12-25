"""The daily product prices job. Today is 2026-01-15 (UTC) unless a test moves the clock."""

from datetime import timedelta
from http import HTTPStatus
from typing import Any

import pytest
from fastapi import FastAPI
from httpx import AsyncClient, Response

from app.jobs.daily_email import run_daily_email_job
from app.jobs.product_prices import MAX_FAILURES_IN_A_ROW, PricesSummary, run_product_prices_job
from app.modules.products.shop_reader import ShopReader
from tests.support.clock import FrozenClock
from tests.support.mail import FakeMailer
from tests.support.shops import FakeShops, product, product_page

PRODUCTS = "/api/v1/tracked-products"
URL = "https://www.trendyol.com/moen/masaj-aleti-p-1"
DAY = timedelta(days=1)


@pytest.fixture
def shops(app: FastAPI) -> FakeShops:
    fake = FakeShops()
    app.state.shop_reader = ShopReader(fake.transport())
    return fake


async def track(client: AsyncClient, shops: FakeShops, url: str = URL, **page: Any) -> None:
    shops.pages[url] = product_page(product("100.00", **page))
    response = await client.post(PRODUCTS, json={"url": url})
    assert response.status_code == HTTPStatus.CREATED, response.text


async def run(app: FastAPI, time_budget_seconds: float = 60) -> PricesSummary:
    state = app.state
    return await run_product_prices_job(
        state.session_factory,
        state.clock,
        state.shop_reader,
        pause_seconds=0,
        time_budget_seconds=time_budget_seconds,
    )


async def drops_of(client: AsyncClient) -> list[tuple[int, int]]:
    """The new and old prices in the notifications, newest first."""
    data = (await client.get("/api/v1/notifications")).json()["data"]
    assert all(item["kind"] == "product_price_dropped" for item in data)
    return [(item["amount_minor"], item["limit_minor"]) for item in data]


async def test_tells_everyone_who_follows_a_product_that_got_cheaper(
    app: FastAPI, ada: AsyncClient, bob: AsyncClient, shops: FakeShops, clock: FrozenClock
) -> None:
    await track(ada, shops)
    await track(bob, shops)
    clock.advance(DAY)
    shops.pages[URL] = product_page(product("80.00"))
    shops.requests.clear()

    summary = await run(app)

    assert (summary.read, len(summary.notified_user_ids)) == (1, 2)
    assert shops.page_requests == [URL]
    [notification] = (await ada.get("/api/v1/notifications")).json()["data"]
    assert notification["subject"] == "Masaj Aleti"
    assert notification["event_date"] == "2026-01-16"
    assert await drops_of(ada) == await drops_of(bob) == [(8_000, 10_000)]
    assert (await ada.get(PRODUCTS)).json()["data"][0]["price_minor"] == 8_000

    assert await run(app) == PricesSummary()
    clock.advance(DAY)
    await run(app)
    assert await drops_of(ada) == [(8_000, 10_000)]


@pytest.mark.parametrize(
    "page",
    [
        product_page(product("100.00")),
        product_page(product("120.00")),
        product_page(product(offers={"price": "1.00", "priceCurrency": "USD"})),
        Response(403),
    ],
)
async def test_says_nothing_without_a_lower_price(
    app: FastAPI, ada: AsyncClient, shops: FakeShops, clock: FrozenClock, page: str | Response
) -> None:
    await track(ada, shops)
    clock.advance(DAY)
    shops.pages[URL] = page

    await run(app)

    assert await drops_of(ada) == []


async def test_a_price_that_rose_and_fell_again_notifies_again(
    app: FastAPI, ada: AsyncClient, shops: FakeShops, clock: FrozenClock
) -> None:
    await track(ada, shops)
    for price in ("80.00", "100.00", "80.00"):
        clock.advance(DAY)
        shops.pages[URL] = product_page(product(price))
        await run(app)

    assert await drops_of(ada) == [(8_000, 10_000), (8_000, 10_000)]


async def test_a_drop_found_by_opening_the_page_notifies_too(
    ada: AsyncClient, shops: FakeShops, clock: FrozenClock
) -> None:
    await track(ada, shops)
    clock.advance(timedelta(hours=1))
    shops.pages[URL] = product_page(product("80.00"))

    await ada.post(f"{PRODUCTS}/refresh")

    assert await drops_of(ada) == [(8_000, 10_000)]


async def test_a_long_name_is_shortened(
    app: FastAPI, ada: AsyncClient, shops: FakeShops, clock: FrozenClock
) -> None:
    await track(ada, shops, name="Kulaklık " * 20)
    clock.advance(DAY)
    shops.pages[URL] = product_page(product("80.00", name="Kulaklık " * 20))

    await run(app)

    [notification] = (await ada.get("/api/v1/notifications")).json()["data"]
    assert notification["subject"].startswith("Kulaklık Kulaklık")
    assert notification["subject"].endswith("…")


async def test_leaves_a_shop_that_refuses_alone_and_goes_on_with_the_others(
    app: FastAPI, ada: AsyncClient, shops: FakeShops, clock: FrozenClock
) -> None:
    refusing = [f"https://www.itopya.com/monitor_u{n}" for n in range(MAX_FAILURES_IN_A_ROW + 1)]
    for url in refusing:
        await track(ada, shops, url)
    await track(ada, shops)
    clock.advance(DAY)
    for url in refusing:
        shops.pages[url] = Response(403)
    shops.requests.clear()

    summary = await run(app)

    assert (summary.read, summary.unreadable) == (1, MAX_FAILURES_IN_A_ROW)
    assert len(shops.page_requests) == MAX_FAILURES_IN_A_ROW + 1


async def test_stops_when_the_time_is_up(
    app: FastAPI, ada: AsyncClient, shops: FakeShops, clock: FrozenClock
) -> None:
    await track(ada, shops)
    clock.advance(DAY)

    assert await run(app, time_budget_seconds=0) == PricesSummary()


async def test_the_daily_email_has_it(
    app: FastAPI, ada: AsyncClient, shops: FakeShops, clock: FrozenClock
) -> None:
    mailer = FakeMailer()
    app.state.mailer = mailer
    await ada.put("/api/v1/email-settings", json={"is_enabled": True, "language": "tr"})
    token = mailer.last_token("confirm")
    await ada.post("/api/v1/email-settings/confirm", json={"token": token})
    await track(ada, shops)
    clock.advance(DAY)
    shops.pages[URL] = product_page(product("80.00"))

    await run(app)
    await run_daily_email_job(app.state.session_factory, mailer, clock, "https://app.example.com")

    assert "Fiyatı düştü: Masaj Aleti" in mailer.sent[-1].text
    assert "Eski fiyat ₺100,00, yeni fiyat ₺80,00." in mailer.sent[-1].text
