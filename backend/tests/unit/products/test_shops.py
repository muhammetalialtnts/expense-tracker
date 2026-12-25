import pytest

from app.modules.products.shops import parse_product_link

TRENDYOL = "https://www.trendyol.com/moen/masaj-aleti-p-1180555655"


@pytest.mark.parametrize(
    ("text", "shop", "url"),
    [
        (TRENDYOL, "trendyol", TRENDYOL),
        (f"  {TRENDYOL}?boutiqueId=1&merchantId=2#top ", "trendyol", TRENDYOL),
        ("http://m.trendyol.com/moen/masaj-aleti-p-1180555655", "trendyol", TRENDYOL),
        ("https://itopya.com/monitor_u33436", "itopya", "https://www.itopya.com/monitor_u33436"),
        (
            "https://www.mediamarkt.com.tr/tr/product/_asus-zenbook-1255314.html",
            "mediamarkt",
            "https://www.mediamarkt.com.tr/tr/product/_asus-zenbook-1255314.html",
        ),
        (
            "https://www.vatanbilgisayar.com/iphone-17-pro.html",
            "vatan",
            "https://www.vatanbilgisayar.com/iphone-17-pro.html",
        ),
    ],
)
def test_recognizes_product_pages(text: str, shop: str, url: str) -> None:
    link = parse_product_link(text)

    assert link is not None
    assert (link.shop.key, link.url) == (shop, url)


@pytest.mark.parametrize(
    "text",
    [
        "",
        "masaj aleti",
        "https://www.trendyol.com/",
        "https://www.trendyol.com/sepet",
        "https://www.hepsiburada.com/kulaklik-p-HBC0001",
        # Never another address, however it is dressed up.
        "http://localhost/moen/masaj-aleti-p-1",
        "https://www.trendyol.com.evil.example/moen/masaj-aleti-p-1",
        "https://www.trendyol.com@evil.example/moen/masaj-aleti-p-1",
        "https://user@www.trendyol.com/moen/masaj-aleti-p-1",
        "https://www.trendyol.com:8080/moen/masaj-aleti-p-1",
        "https://www.trendyol.com:port/moen/masaj-aleti-p-1",
        "file://www.trendyol.com/moen/masaj-aleti-p-1",
        f"https://www.trendyol.com/moen/{'a' * 600}-p-1",
    ],
)
def test_refuses_everything_else(text: str) -> None:
    assert parse_product_link(text) is None
