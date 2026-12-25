from datetime import timedelta
from http import HTTPStatus
from typing import Any

import pytest
from fastapi import FastAPI
from httpx import AsyncClient, Response

from app.modules.products.service import MAX_PRODUCTS_PER_USER, MAX_READS_PER_REFRESH
from app.modules.products.shop_reader import ShopReader
from tests.support.clock import FrozenClock
from tests.support.shops import FakeShops, product, product_page

PRODUCTS = "/api/v1/tracked-products"
REFRESH = f"{PRODUCTS}/refresh"
URL = "https://www.trendyol.com/moen/masaj-aleti-p-1"


@pytest.fixture
def shops(app: FastAPI) -> FakeShops:
    fake = FakeShops()
    fake.pages[URL] = product_page(product("100.00"))
    app.state.shop_reader = ShopReader(fake.transport())
    return fake


async def add(client: AsyncClient, url: str = URL) -> Response:
    return await client.post(PRODUCTS, json={"url": url})


async def products_of(client: AsyncClient) -> list[dict[str, Any]]:
    result: list[dict[str, Any]] = (await client.get(PRODUCTS)).json()["data"]
    return result


def code_of(response: Response) -> str:
    return str(response.json()["error"]["code"])


async def test_adds_a_product_with_the_price_from_the_shop(
    ada: AsyncClient, bob: AsyncClient, shops: FakeShops
) -> None:
    response = await add(ada, f"{URL}?merchantId=5")

    assert response.status_code == HTTPStatus.CREATED, response.text
    created = response.json()
    assert created["url"] == URL
    assert (created["shop"], created["name"]) == ("trendyol", "Masaj Aleti")
    assert (created["price_minor"], created["currency"]) == (10_000, "TRY")
    assert created["is_in_stock"]
    assert created["is_readable"]
    assert await products_of(ada) == [created]
    assert await products_of(bob) == []


async def test_reads_again_only_after_an_hour_and_remembers_the_lowest(
    ada: AsyncClient, shops: FakeShops, clock: FrozenClock
) -> None:
    await add(ada)
    shops.pages[URL] = product_page(product("80.00"))

    clock.advance(timedelta(minutes=59))
    assert (await ada.post(REFRESH)).json()["data"][0]["price_minor"] == 10_000

    clock.advance(timedelta(minutes=1))
    [cheaper] = (await ada.post(REFRESH)).json()["data"]
    assert (cheaper["price_minor"], cheaper["lowest_price_minor"]) == (8_000, 8_000)

    shops.pages[URL] = product_page(product("120.00"))
    clock.advance(timedelta(hours=1))
    [dearer] = (await ada.post(REFRESH)).json()["data"]
    assert (dearer["price_minor"], dearer["lowest_price_minor"]) == (12_000, 8_000)
    assert dearer["added_price_minor"] == 10_000


@pytest.mark.parametrize(
    "page",
    [
        Response(403),
        product_page(product(offers={"price": "1.00", "priceCurrency": "USD"})),
    ],
)
async def test_keeps_the_last_price_when_the_shop_gives_no_usable_one(
    ada: AsyncClient, shops: FakeShops, clock: FrozenClock, page: str | Response
) -> None:
    await add(ada)
    shops.pages[URL] = page
    clock.advance(timedelta(hours=1))

    [found] = (await ada.post(REFRESH)).json()["data"]

    assert (found["price_minor"], found["currency"]) == (10_000, "TRY")
    assert found["is_readable"] is False


async def test_a_refresh_reads_a_few_and_only_ones_own(
    ada: AsyncClient, bob: AsyncClient, shops: FakeShops, clock: FrozenClock
) -> None:
    for number in range(MAX_READS_PER_REFRESH + 1):
        url = f"https://www.itopya.com/monitor_u{number}"
        shops.pages[url] = product_page(product())
        assert (await add(ada, url)).status_code == HTTPStatus.CREATED
    clock.advance(timedelta(hours=1))
    shops.requests.clear()

    await bob.post(REFRESH)
    assert shops.page_requests == []
    await ada.post(REFRESH)
    assert len(shops.page_requests) == MAX_READS_PER_REFRESH
    await ada.post(REFRESH)
    assert len(shops.page_requests) == MAX_READS_PER_REFRESH + 1


async def test_refuses_links_it_cannot_follow(ada: AsyncClient, shops: FakeShops) -> None:
    unknown = await add(ada, "https://www.hepsiburada.com/kulaklik-p-1")
    assert (unknown.status_code, code_of(unknown)) == (400, "PRODUCT_LINK_UNSUPPORTED")

    missing = await add(ada, "https://www.trendyol.com/moen/yok-p-2")
    assert (missing.status_code, code_of(missing)) == (503, "PRODUCT_UNREADABLE")

    assert (await add(ada, "")).status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert await products_of(ada) == []


async def test_a_product_is_on_the_list_once(
    ada: AsyncClient, bob: AsyncClient, shops: FakeShops
) -> None:
    await add(ada)

    again = await add(ada, f"{URL}?x=1")

    assert (again.status_code, code_of(again)) == (409, "PRODUCT_ALREADY_TRACKED")
    assert (await add(bob)).status_code == HTTPStatus.CREATED


async def test_the_list_has_an_end(ada: AsyncClient, shops: FakeShops) -> None:
    for number in range(MAX_PRODUCTS_PER_USER):
        url = f"https://www.itopya.com/monitor_u{number}"
        shops.pages[url] = product_page(product())
        await add(ada, url)

    full = await add(ada)

    assert (full.status_code, code_of(full)) == (409, "TOO_MANY_PRODUCTS")


async def test_deletes_ones_own_only(ada: AsyncClient, bob: AsyncClient, shops: FakeShops) -> None:
    created = (await add(ada)).json()
    path = f"{PRODUCTS}/{created['id']}"

    assert (await bob.delete(path)).status_code == HTTPStatus.NOT_FOUND
    assert (await ada.delete(path)).status_code == HTTPStatus.NO_CONTENT
    assert await products_of(ada) == []


async def test_needs_a_signed_in_user(client: AsyncClient, shops: FakeShops) -> None:
    assert (await client.get(PRODUCTS)).status_code == HTTPStatus.UNAUTHORIZED
    assert (await add(client)).status_code == HTTPStatus.UNAUTHORIZED
    assert (await client.post(REFRESH)).status_code == HTTPStatus.UNAUTHORIZED
    assert shops.requests == []
