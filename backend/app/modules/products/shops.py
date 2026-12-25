"""The shops whose prices can be followed.

A shop belongs here only if its robots.txt and terms leave product pages open to programs and the
page states the price as schema.org data. Shops that turn programs away are left out; nothing here
works around that. The fixed list also keeps the API from being sent to any other address.
"""

import re
from dataclasses import dataclass
from urllib.parse import urlsplit

from app.models.tracked_product import PRODUCT_URL_MAX_LENGTH


@dataclass(frozen=True)
class Shop:
    key: str
    name: str
    host: str
    #: What the path of a product page looks like.
    product_path: re.Pattern[str]


SHOPS = (
    Shop("trendyol", "Trendyol", "www.trendyol.com", re.compile(r"/[^/]+/[^/]+-p-\d+")),
    Shop("itopya", "İtopya", "www.itopya.com", re.compile(r"/[^/]+_u\d+")),
    Shop(
        "mediamarkt",
        "MediaMarkt",
        "www.mediamarkt.com.tr",
        re.compile(r"/tr/product/[^/]+-\d+\.html"),
    ),
    Shop("vatan", "Vatan Bilgisayar", "www.vatanbilgisayar.com", re.compile(r"/[^/]+\.html")),
)
_SHOP_BY_HOST = {shop.host: shop for shop in SHOPS}
_NAME_BY_KEY = {shop.key: shop.name for shop in SHOPS}


def shop_name(key: str) -> str:
    """The key itself for a shop that was taken off the list."""
    return _NAME_BY_KEY.get(key, key)


@dataclass(frozen=True)
class ProductLink:
    shop: Shop
    url: str


def parse_product_link(text: str) -> ProductLink | None:
    """The product page a pasted link leads to, or `None` if no known shop has such a page.

    The part after "?" is left out: it says where the visitor came from, and robots.txt often
    closes it."""
    try:
        parts = urlsplit(text.strip())
        has_port = parts.port is not None
    except ValueError:
        return None
    host = (parts.hostname or "").removeprefix("www.").removeprefix("m.")
    shop = _SHOP_BY_HOST.get(f"www.{host}")
    if shop is None or parts.scheme not in ("http", "https") or has_port or parts.username:
        return None
    if not shop.product_path.fullmatch(parts.path):
        return None
    url = f"https://{shop.host}{parts.path}"
    return ProductLink(shop, url) if len(url) <= PRODUCT_URL_MAX_LENGTH else None
