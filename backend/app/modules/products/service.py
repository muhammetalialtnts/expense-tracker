"""Products whose price the user follows."""

import asyncio
import uuid
from datetime import datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.models import TrackedProduct, User
from app.modules.products import repository
from app.modules.products.errors import (
    ProductAlreadyTrackedError,
    ProductLinkUnsupportedError,
    ProductNotFoundError,
    ProductUnreadableError,
    TooManyProductsError,
)
from app.modules.products.page_data import ProductData
from app.modules.products.shop_reader import ShopReader
from app.modules.products.shops import ProductLink, parse_product_link

MAX_PRODUCTS_PER_USER = 30
#: A price read less than this long ago is not read again.
PRICE_MAX_AGE = timedelta(hours=1)
#: How many prices one request may read; the next one goes on with the others.
MAX_READS_PER_REFRESH = 10


def require_product_link(url: str) -> ProductLink:
    link = parse_product_link(url)
    if link is None:
        raise ProductLinkUnsupportedError
    return link


async def add_product(
    session: AsyncSession, user: User, link: ProductLink, reader: ShopReader, clock: Clock
) -> TrackedProduct:
    if await repository.is_tracked(session, user.id, link.url):
        raise ProductAlreadyTrackedError
    if await repository.count_products(session, user.id) >= MAX_PRODUCTS_PER_USER:
        raise TooManyProductsError
    found = await reader.read(link)
    product = TrackedProduct(
        user_id=user.id,
        shop=link.shop.key,
        url=link.url,
        name=found.name,
        currency=found.currency,
        price_minor=found.price_minor,
        added_price_minor=found.price_minor,
        lowest_price_minor=found.price_minor,
        is_in_stock=found.is_in_stock,
        checked_at=clock.now(),
        is_readable=True,
    )
    await repository.add_product(session, product)
    return product


async def refresh_prices(
    session: AsyncSession, user: User, reader: ShopReader, clock: Clock
) -> None:
    """Read the prices that are no longer fresh. One that can't be read keeps its last price."""
    now = clock.now()
    products = await repository.list_checked_before(
        session, user.id, now - PRICE_MAX_AGE, limit=MAX_READS_PER_REFRESH
    )
    found = await asyncio.gather(*(_read_or_none(reader, product.url) for product in products))
    for product, data in zip(products, found, strict=True):
        apply_reading(product, data, now)
    await session.flush()


async def _read_or_none(reader: ShopReader, url: str) -> ProductData | None:
    # A shop may have been taken off the list since the product was added.
    link = parse_product_link(url)
    if link is None:
        return None
    try:
        return await reader.read(link)
    except ProductUnreadableError:
        return None


def apply_reading(product: TrackedProduct, data: ProductData | None, now: datetime) -> None:
    product.checked_at = now
    # Prices in different currencies can't be compared.
    product.is_readable = data is not None and data.currency == product.currency
    if data is None or not product.is_readable:
        return
    product.name = data.name
    product.price_minor = data.price_minor
    product.lowest_price_minor = min(product.lowest_price_minor, data.price_minor)
    product.is_in_stock = data.is_in_stock


async def delete_product(session: AsyncSession, user: User, product_id: uuid.UUID) -> None:
    product = await repository.get_product(session, user.id, product_id)
    if product is None:
        raise ProductNotFoundError
    await repository.delete_product(session, product)
