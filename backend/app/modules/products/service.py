"""Products whose price the user follows."""

import asyncio
import uuid
from datetime import datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.domain.dates import parse_timezone, today_in
from app.models import NotificationKind, TrackedProduct, User
from app.models.notification import SUBJECT_MAX_LENGTH
from app.modules.notifications import repository as notifications
from app.modules.notifications.repository import NewNotification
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
    found = await asyncio.gather(*(read_or_none(reader, product.url) for product in products))
    for product, data in zip(products, found, strict=True):
        await _store_reading(session, product, data, timezone=user.timezone, now=now)
    await session.flush()


async def store_reading_for_everyone(
    session: AsyncSession, url: str, data: ProductData | None, clock: Clock
) -> set[uuid.UUID]:
    """One reading for all who follow the product. Returns who was told that it got cheaper."""
    notified = set()
    for product, timezone in await repository.lock_products_with_url(session, url):
        if await _store_reading(session, product, data, timezone=timezone, now=clock.now()):
            notified.add(product.user_id)
    return notified


async def _store_reading(
    session: AsyncSession,
    product: TrackedProduct,
    data: ProductData | None,
    *,
    timezone: str,
    now: datetime,
) -> bool:
    """Whether the product got cheaper, which notifies its owner."""
    old_price_minor = product.price_minor
    apply_reading(product, data, now)
    if product.price_minor >= old_price_minor:
        return False
    today = today_in(parse_timezone(timezone), now)
    kind = NotificationKind.PRODUCT_PRICE_DROPPED
    event = NewNotification(
        # With the day, so a price that rose and fell again notifies again.
        event_key=f"{kind}:{product.id}:{today}:{product.price_minor}",
        kind=kind,
        subject=_shorten(product.name, SUBJECT_MAX_LENGTH),
        amount_minor=product.price_minor,
        limit_minor=old_price_minor,
        currency=product.currency,
        event_date=today,
    )
    await notifications.add_new(session, product.user_id, [event], now=now)
    return True


def _shorten(text: str, max_length: int) -> str:
    return text if len(text) <= max_length else f"{text[: max_length - 1].rstrip()}…"


async def read_or_none(reader: ShopReader, url: str) -> ProductData | None:
    """`None` when the shop gives no price."""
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
