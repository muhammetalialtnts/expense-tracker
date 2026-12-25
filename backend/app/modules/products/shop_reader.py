"""Fetches product pages, politely: it says that it is a program, follows robots.txt and never
sends a shop many requests at once. A shop that refuses is not asked in another way."""

import asyncio
import logging
import time
from http import HTTPStatus
from urllib.parse import urljoin, urlsplit
from urllib.robotparser import RobotFileParser

import httpx

from app.modules.products.errors import ProductUnreadableError
from app.modules.products.page_data import ProductData, read_product
from app.modules.products.shops import ProductLink, Shop, parse_product_link

logger = logging.getLogger(__name__)

USER_AGENT = "PriceCheckBot/1.0"
REQUEST_TIMEOUT_SECONDS = 10
#: For one product in all: waiting for its turn, the rules, the page and redirects.
READ_TIMEOUT_SECONDS = 20
MAX_PAGE_BYTES = 5 * 1024 * 1024
MAX_REDIRECTS = 3
ROBOTS_MAX_AGE_SECONDS = 24 * 60 * 60
MAX_REQUESTS_AT_ONCE_PER_SHOP = 2


class ShopReader:
    def __init__(self, transport: httpx.AsyncBaseTransport | None = None) -> None:
        self._client = httpx.AsyncClient(
            headers={"User-Agent": USER_AGENT, "Accept-Language": "tr"},
            timeout=REQUEST_TIMEOUT_SECONDS,
            transport=transport,
        )
        self._robots: dict[str, tuple[float, RobotFileParser]] = {}
        self._slots: dict[str, asyncio.Semaphore] = {}

    async def aclose(self) -> None:
        await self._client.aclose()

    async def read(self, link: ProductLink) -> ProductData:
        """The product's name and price now, or `ProductUnreadableError`."""
        slots = self._slots.setdefault(
            link.shop.key, asyncio.Semaphore(MAX_REQUESTS_AT_ONCE_PER_SHOP)
        )
        try:
            async with asyncio.timeout(READ_TIMEOUT_SECONDS), slots:
                page = await self._fetch_page(link)
        except (httpx.HTTPError, TimeoutError) as exc:
            logger.warning("Could not reach %s: %s", link.shop.key, type(exc).__name__)
            raise ProductUnreadableError from exc
        product = read_product(page)
        if product is None:
            logger.warning("No price found on a page of %s", link.shop.key)
            raise ProductUnreadableError
        return product

    async def _fetch_page(self, link: ProductLink) -> str:
        robots = await self._robots_of(link.shop)
        for _ in range(MAX_REDIRECTS + 1):
            if not robots.can_fetch(USER_AGENT, link.url):
                logger.warning("robots.txt of %s closes a product page", link.shop.key)
                raise ProductUnreadableError
            async with self._client.stream("GET", link.url) as response:
                if response.has_redirect_location:
                    link = _redirect_target(link, response.headers["Location"])
                    continue
                if response.status_code != HTTPStatus.OK:
                    logger.warning("%s answered %d", link.shop.key, response.status_code)
                    raise ProductUnreadableError
                return await _read_limited(response)
        raise ProductUnreadableError

    async def _robots_of(self, shop: Shop) -> RobotFileParser:
        known = self._robots.get(shop.key)
        if known and time.monotonic() - known[0] < ROBOTS_MAX_AGE_SECONDS:
            return known[1]
        response = await self._client.get(f"https://{shop.host}/robots.txt")
        if response.status_code != HTTPStatus.OK:
            # No rules to follow means no permission to rely on.
            raise ProductUnreadableError
        robots = RobotFileParser()
        robots.parse(response.text.splitlines())
        self._robots[shop.key] = (time.monotonic(), robots)
        return robots


def _redirect_target(link: ProductLink, location: str) -> ProductLink:
    """Only to another product page of the same shop, never to another address."""
    target = parse_product_link(urljoin(link.url, location))
    if target is None or target.shop != link.shop:
        logger.warning("%s led to %s", link.shop.key, urlsplit(location).path[:100])
        raise ProductUnreadableError
    return target


async def _read_limited(response: httpx.Response) -> str:
    content = bytearray()
    async for chunk in response.aiter_bytes():
        content += chunk
        if len(content) > MAX_PAGE_BYTES:
            raise ProductUnreadableError
    return content.decode(response.charset_encoding or "utf-8", errors="replace")
