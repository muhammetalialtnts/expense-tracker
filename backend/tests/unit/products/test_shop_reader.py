from collections.abc import AsyncIterator

import httpx
import pytest

from app.modules.products.errors import ProductUnreadableError
from app.modules.products.shop_reader import MAX_PAGE_BYTES, USER_AGENT, ShopReader
from app.modules.products.shops import ProductLink, parse_product_link
from tests.support.shops import FakeShops, product, product_page

URL = "https://www.trendyol.com/moen/masaj-aleti-p-1"
MOVED = "https://www.trendyol.com/moen/yeni-masaj-aleti-p-1"


def link_to(url: str = URL) -> ProductLink:
    link = parse_product_link(url)
    assert link is not None
    return link


@pytest.fixture
def shops() -> FakeShops:
    fake = FakeShops()
    fake.pages[URL] = product_page(product())
    return fake


@pytest.fixture
async def reader(shops: FakeShops) -> AsyncIterator[ShopReader]:
    reader = ShopReader(shops.transport())
    yield reader
    await reader.aclose()


async def test_says_who_it_is_and_asks_for_the_rules_once(
    reader: ShopReader, shops: FakeShops
) -> None:
    assert (await reader.read(link_to())).price_minor == 207_200
    await reader.read(link_to())

    assert [request.url.path for request in shops.requests] == [
        "/robots.txt",
        "/moen/masaj-aleti-p-1",
        "/moen/masaj-aleti-p-1",
    ]
    assert {request.headers["User-Agent"] for request in shops.requests} == {USER_AGENT}


@pytest.mark.parametrize("robots", ["User-agent: *\nDisallow: /moen/", None])
async def test_stays_away_when_the_shop_says_so(
    reader: ShopReader, shops: FakeShops, robots: str | None
) -> None:
    shops.robots = robots

    with pytest.raises(ProductUnreadableError):
        await reader.read(link_to())
    assert shops.page_requests == []


async def test_follows_a_product_that_moved(reader: ShopReader, shops: FakeShops) -> None:
    shops.pages[URL] = httpx.Response(301, headers={"Location": "/moen/yeni-masaj-aleti-p-1"})
    shops.pages[MOVED] = product_page(product("5"))

    assert (await reader.read(link_to())).price_minor == 500


@pytest.mark.parametrize(
    "location",
    ["https://evil.example/", "http://169.254.169.254/latest/", "https://www.itopya.com/a_u1", URL],
)
async def test_never_follows_elsewhere_or_forever(
    reader: ShopReader, shops: FakeShops, location: str
) -> None:
    shops.pages[URL] = httpx.Response(302, headers={"Location": location})

    with pytest.raises(ProductUnreadableError):
        await reader.read(link_to())
    assert set(shops.page_requests) == {URL}


@pytest.mark.parametrize(
    "page",
    [httpx.Response(403), httpx.Response(503), "<html></html>", "x" * (MAX_PAGE_BYTES + 1)],
)
async def test_reports_pages_it_cannot_use(
    reader: ShopReader, shops: FakeShops, page: str | httpx.Response
) -> None:
    shops.pages[URL] = page

    with pytest.raises(ProductUnreadableError):
        await reader.read(link_to())


async def test_reports_a_shop_it_cannot_reach() -> None:
    def fail(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectTimeout("too slow", request=request)

    with pytest.raises(ProductUnreadableError):
        await ShopReader(httpx.MockTransport(fail)).read(link_to())
