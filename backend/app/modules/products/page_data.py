"""Finds the price in a product page. No I/O.

Shops state it for search engines as schema.org data (JSON-LD), so nothing is guessed from the
page's looks."""

import html
import json
from collections.abc import Iterator
from dataclasses import dataclass
from decimal import Decimal
from html.parser import HTMLParser
from typing import Any

from app.domain.money import (
    MAX_SAFE_AMOUNT_MINOR,
    InvalidAmountError,
    UnsupportedCurrencyError,
    normalize_currency,
    to_minor_units,
)
from app.models.tracked_product import PRODUCT_NAME_MAX_LENGTH

_JSON_LD = "application/ld+json"
_PRODUCT_TYPES = frozenset({"Product", "ProductGroup"})
_IN_STOCK = frozenset({"InStock", "LimitedAvailability", "OnlineOnly", "PreOrder", "BackOrder"})


@dataclass(frozen=True)
class ProductData:
    name: str
    price_minor: int
    currency: str
    is_in_stock: bool


class _JsonLdCollector(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.blocks: list[str] = []
        self._is_inside = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self._is_inside = tag == "script" and dict(attrs).get("type") == _JSON_LD
        if self._is_inside:
            self.blocks.append("")

    def handle_endtag(self, tag: str) -> None:
        self._is_inside = False

    def handle_data(self, data: str) -> None:
        if self._is_inside:
            self.blocks[-1] += data


def read_product(page: str) -> ProductData | None:
    """The page's main product, or `None` when it states no usable price."""
    collector = _JsonLdCollector()
    collector.feed(page)
    for block in collector.blocks:
        try:
            # Decimal, because a float can't hold most prices exactly.
            content = json.loads(block, parse_float=Decimal, strict=False)
        except (ValueError, RecursionError):
            continue
        for product in _products_in(content):
            if found := _to_product_data(product):
                return found
    return None


# Any: the shop decides what is in the JSON, so everything read from it is checked.
def _products_in(content: Any) -> Iterator[dict[str, Any]]:
    """The outermost products only: those inside lists of similar items are other products."""
    if isinstance(content, list):
        for item in content:
            yield from _products_in(item)
    elif isinstance(content, dict):
        if _PRODUCT_TYPES & _types_of(content):
            yield content
            yield from _products_in(content.get("hasVariant"))
        else:
            for key in ("@graph", "mainEntity", "object"):
                yield from _products_in(content.get(key))


def _types_of(content: dict[str, Any]) -> set[str]:
    types = content.get("@type")
    return {str(name) for name in (types if isinstance(types, list) else [types])}


def _to_product_data(product: dict[str, Any]) -> ProductData | None:
    name = product.get("name")
    offers = product.get("offers")
    if not isinstance(name, str) or not name.strip():
        return None
    for offer in offers if isinstance(offers, list) else [offers]:
        if not isinstance(offer, dict):
            continue
        if (price := _price_of(offer)) is None:
            continue
        amount_minor, currency = price
        return ProductData(
            name=" ".join(html.unescape(name).split())[:PRODUCT_NAME_MAX_LENGTH],
            price_minor=amount_minor,
            currency=currency,
            is_in_stock=_is_in_stock(offer),
        )
    return None


def _price_of(offer: dict[str, Any]) -> tuple[int, str] | None:
    value = offer.get("price", offer.get("lowPrice"))
    if isinstance(value, bool) or not isinstance(value, int | str | Decimal):
        return None
    try:
        currency = normalize_currency(str(offer.get("priceCurrency")))
        amount_minor = to_minor_units(str(value), currency)
    except (InvalidAmountError, UnsupportedCurrencyError):
        return None
    return (amount_minor, currency) if 0 < amount_minor <= MAX_SAFE_AMOUNT_MINOR else None


def _is_in_stock(offer: dict[str, Any]) -> bool:
    """Shops that don't say are taken to have it."""
    availability = offer.get("availability")
    if not isinstance(availability, str):
        return True
    return availability.rstrip("/").rsplit("/", 1)[-1] in _IN_STOCK
