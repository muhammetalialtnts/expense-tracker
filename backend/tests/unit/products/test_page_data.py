from typing import Any

import pytest

from app.modules.products.page_data import ProductData, read_product
from tests.support.shops import product, product_page

EXPECTED = ProductData(name="Masaj Aleti", price_minor=207_200, currency="TRY", is_in_stock=True)


def offer(**fields: Any) -> dict[str, Any]:
    return {"@type": "Offer", "priceCurrency": "TRY", "price": "2072.00", **fields}


@pytest.mark.parametrize(
    "content",
    [
        product(),
        product(2072),
        product(2072.0),
        [{"@type": "BreadcrumbList"}, product()],
        {"@graph": [product()]},
        {"@type": "BuyAction", "object": product()},
        {"@type": "WebPage", "mainEntity": product()},
        product(offers=[offer()]),
        product(offers={"@type": "AggregateOffer", "lowPrice": "2072", "priceCurrency": "TRY"}),
        {"@type": "ProductGroup", "name": "Masaj", "hasVariant": [product(), product("9999")]},
        {**product(), "@type": ["Product", "Thing"]},
    ],
)
def test_finds_the_price_in_the_ways_shops_state_it(content: Any) -> None:
    assert read_product(product_page(content)) == EXPECTED


def test_skips_broken_blocks_and_similar_products() -> None:
    similar = {"@type": "ItemList", "itemListElement": [{"item": product("1.00")}]}
    broken = '<script type="application/ld+json">{oops</script>'

    assert read_product(broken + product_page(similar, product())) == EXPECTED


def test_cleans_the_name() -> None:
    page = product_page(product(name="Monit&ouml;r  24&quot;\n"))

    found = read_product(page)
    assert found is not None
    assert found.name == 'Monitör 24"'


@pytest.mark.parametrize(
    ("availability", "is_in_stock"),
    [("https://schema.org/OutOfStock", False), ("InStock", True), (None, True)],
)
def test_reads_the_stock(availability: str | None, is_in_stock: bool) -> None:
    found = read_product(product_page(product(offers=offer(availability=availability))))

    assert found is not None
    assert found.is_in_stock is is_in_stock


@pytest.mark.parametrize(
    "content",
    [
        product("0"),
        product("-5"),
        product("free"),
        product("NaN"),
        product(True),
        product(None),
        product("2.072,00"),
        product(offers=None),
        product(offers=offer(priceCurrency="XXX")),
        product(name=" "),
        {"@type": "Organization", "name": "Shop"},
        "text",
    ],
)
def test_finds_nothing_without_a_usable_price(content: Any) -> None:
    assert read_product(product_page(content)) is None
