"""Stand-ins for online shops: no test ever asks a real one."""

import json
from typing import Any

import httpx

ROBOTS = "User-agent: *\nDisallow: /closed/\n"


def product_page(*products: Any) -> str:
    """An HTML page that states these products the way shops do."""
    scripts = "".join(
        f'<script type="application/ld+json">{json.dumps(product)}</script>' for product in products
    )
    return f"<html><head><title>Shop</title>{scripts}</head><body>99,00 TL</body></html>"


def product(price: Any = "2072.00", **overrides: Any) -> dict[str, Any]:
    return {
        "@context": "https://schema.org",
        "@type": "Product",
        "name": "Masaj Aleti",
        "offers": {
            "@type": "Offer",
            "priceCurrency": "TRY",
            "price": price,
            "availability": "https://schema.org/InStock",
        },
        **overrides,
    }


class FakeShops:
    """Pages by URL. What has no page answers 404."""

    def __init__(self) -> None:
        self.pages: dict[str, str | httpx.Response] = {}
        self.robots: str | None = ROBOTS
        self.requests: list[httpx.Request] = []

    @property
    def page_requests(self) -> list[str]:
        return [str(r.url) for r in self.requests if r.url.path != "/robots.txt"]

    def answer(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if request.url.path == "/robots.txt":
            return httpx.Response(200 if self.robots is not None else 403, text=self.robots or "")
        page = self.pages.get(str(request.url), httpx.Response(404))
        return page if isinstance(page, httpx.Response) else httpx.Response(200, text=page)

    def transport(self) -> httpx.MockTransport:
        return httpx.MockTransport(self.answer)
