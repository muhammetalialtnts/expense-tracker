"""Subscription services people can pick from, with their plans and prices in Turkey.

Prices are typed in by hand from each service's own website and dated with `prices_checked_on`;
the app never fetches them. `amount_minor` is `None` when the service's own price in lira could not
be confirmed: the user enters what they pay. Ids are stored on recurring payments, so never
change or reuse one.
"""

from dataclasses import dataclass
from datetime import date
from enum import StrEnum

from app.domain.schedule import Frequency

CATALOGUE_CURRENCY = "TRY"


class Language(StrEnum):
    EN = "en"
    TR = "tr"


@dataclass(frozen=True)
class LocalizedName:
    en: str
    tr: str

    def in_language(self, language: Language) -> str:
        return self.tr if language is Language.TR else self.en

    def all(self) -> tuple[str, ...]:
        return (self.en, self.tr)


class SubscriptionCategory(StrEnum):
    STREAMING = "streaming"
    MUSIC = "music"
    GAMING = "gaming"
    CLOUD = "cloud"
    AI = "ai"
    OTHER = "other"


@dataclass(frozen=True)
class CategoryTemplate:
    """The expense category a subscription goes to; created when the user has none by that name."""

    name: LocalizedName
    color: str
    icon: str


CATEGORY_TEMPLATES: dict[SubscriptionCategory, CategoryTemplate] = {
    SubscriptionCategory.STREAMING: CategoryTemplate(
        LocalizedName("Streaming", "Dizi ve film"), "#ef4444", "tv"
    ),
    SubscriptionCategory.MUSIC: CategoryTemplate(
        LocalizedName("Music", "Müzik"), "#22c55e", "music"
    ),
    SubscriptionCategory.GAMING: CategoryTemplate(
        LocalizedName("Gaming", "Oyun"), "#3b82f6", "gamepad-2"
    ),
    SubscriptionCategory.CLOUD: CategoryTemplate(
        LocalizedName("Cloud storage", "Bulut depolama"), "#0ea5e9", "cloud"
    ),
    SubscriptionCategory.AI: CategoryTemplate(
        LocalizedName("AI tools", "Yapay zekâ"), "#14b8a6", "sparkles"
    ),
    # The default category every user starts with (`categories/defaults.py`).
    SubscriptionCategory.OTHER: CategoryTemplate(
        LocalizedName("Subscriptions", "Abonelikler"), "#ec4899", "repeat"
    ),
}


@dataclass(frozen=True)
class Plan:
    id: str
    name: LocalizedName
    amount_minor: int | None
    frequency: Frequency = Frequency.MONTHLY
    interval: int = 1


@dataclass(frozen=True)
class Service:
    id: str
    name: str
    category: SubscriptionCategory
    #: Background of the tile that shows the service's initial (white text must be readable).
    color: str
    prices_checked_on: date
    plans: tuple[Plan, ...]


def _same(name: str) -> LocalizedName:
    return LocalizedName(name, name)


_INDIVIDUAL = LocalizedName("Individual", "Bireysel")
_STUDENT = LocalizedName("Student", "Öğrenci")
_FAMILY = LocalizedName("Family", "Aile")
_STANDARD = LocalizedName("Standard", "Standart")

_CHECKED_2026_12_12 = date(2026, 12, 12)

CATALOGUE: tuple[Service, ...] = (
    # help.netflix.com/tr/node/24926/tr
    Service(
        "netflix",
        "Netflix",
        SubscriptionCategory.STREAMING,
        "#b20710",
        _CHECKED_2026_12_12,
        (
            Plan("basic", LocalizedName("Basic", "Temel"), 25_999),
            Plan("standard", _STANDARD, 38_999),
            Plan("premium", _same("Premium"), 49_999),
        ),
    ),
    # www.disneyplus.com/tr-tr
    Service(
        "disney-plus",
        "Disney+",
        SubscriptionCategory.STREAMING,
        "#113ccf",
        _CHECKED_2026_12_12,
        (
            Plan("with-ads", LocalizedName("With ads", "Reklamlı"), 24_990),
            Plan("ad-free", LocalizedName("Ad-free", "Reklamsız"), 44_990),
            Plan(
                "with-ads-yearly",
                LocalizedName("With ads, yearly", "Reklamlı, yıllık"),
                249_900,
                Frequency.YEARLY,
            ),
            Plan(
                "ad-free-yearly",
                LocalizedName("Ad-free, yearly", "Reklamsız, yıllık"),
                449_900,
                Frequency.YEARLY,
            ),
        ),
    ),
    # www.hbomax.com/tr/tr (the regular price; new members pay less at first)
    Service(
        "hbo-max",
        "HBO Max",
        SubscriptionCategory.STREAMING,
        "#5b21b6",
        _CHECKED_2026_12_12,
        (
            Plan("basic-with-ads", LocalizedName("Basic with ads", "Reklamlı Temel"), 19_990),
            Plan("standard", _STANDARD, 25_990),
            Plan("premium", LocalizedName("Premium", "Özel"), 34_990),
        ),
    ),
    # Amazon's own page could not be read, so the price is left to the user.
    Service(
        "amazon-prime",
        "Amazon Prime",
        SubscriptionCategory.STREAMING,
        "#00688d",
        _CHECKED_2026_12_12,
        (Plan("monthly", LocalizedName("Monthly", "Aylık"), None),),
    ),
    # www.youtube.com/premium
    Service(
        "youtube-premium",
        "YouTube Premium",
        SubscriptionCategory.STREAMING,
        "#c4001a",
        _CHECKED_2026_12_12,
        (
            Plan("individual", _INDIVIDUAL, 11_999),
            Plan("family", _FAMILY, 23_999),
            Plan("student", _STUDENT, 7_999),
            Plan("lite", _same("Lite"), 7_999),
        ),
    ),
    # www.spotify.com/tr-tr/premium
    Service(
        "spotify",
        "Spotify",
        SubscriptionCategory.MUSIC,
        "#15803d",
        _CHECKED_2026_12_12,
        (
            Plan("individual", _INDIVIDUAL, 11_500),
            Plan("student", _STUDENT, 6_000),
            Plan("duo", _same("Duo"), 15_900),
            Plan("family", _FAMILY, 19_900),
        ),
    ),
    # www.apple.com/tr/apple-music
    Service(
        "apple-music",
        "Apple Music",
        SubscriptionCategory.MUSIC,
        "#be123c",
        _CHECKED_2026_12_12,
        (
            Plan("individual", _INDIVIDUAL, 8_999),
            Plan("student", _STUDENT, 4_999),
            Plan("family", _FAMILY, 14_999),
        ),
    ),
    # www.playstation.com/tr-tr/ps-plus
    Service(
        "playstation-plus",
        "PlayStation Plus",
        SubscriptionCategory.GAMING,
        "#00439c",
        _CHECKED_2026_12_12,
        (
            Plan("essential", _same("Essential"), 40_000),
            Plan("extra", _same("Extra"), 60_000),
            Plan("deluxe", _same("Deluxe"), 71_000),
            Plan(
                "essential-yearly",
                LocalizedName("Essential, 12 months", "Essential, 12 aylık"),
                289_000,
                Frequency.YEARLY,
            ),
            Plan(
                "extra-yearly",
                LocalizedName("Extra, 12 months", "Extra, 12 aylık"),
                481_000,
                Frequency.YEARLY,
            ),
            Plan(
                "deluxe-yearly",
                LocalizedName("Deluxe, 12 months", "Deluxe, 12 aylık"),
                556_000,
                Frequency.YEARLY,
            ),
        ),
    ),
    # www.xbox.com/tr-TR/xbox-game-pass
    Service(
        "xbox-game-pass",
        "Xbox Game Pass",
        SubscriptionCategory.GAMING,
        "#107c10",
        _CHECKED_2026_12_12,
        (
            Plan("essential", _same("Essential"), 26_900),
            Plan("premium", _same("Premium"), 40_900),
            Plan("ultimate", _same("Ultimate"), 52_900),
            Plan("pc", LocalizedName("PC only", "Yalnızca bilgisayar"), 41_900),
        ),
    ),
    # support.apple.com/tr-tr/108047
    Service(
        "icloud-plus",
        "iCloud+",
        SubscriptionCategory.CLOUD,
        "#0369a1",
        _CHECKED_2026_12_12,
        (
            Plan("50-gb", _same("50 GB"), 4_999),
            Plan("200-gb", _same("200 GB"), 16_999),
            Plan("2-tb", _same("2 TB"), 54_999),
            Plan("6-tb", _same("6 TB"), 169_999),
            Plan("12-tb", _same("12 TB"), 339_999),
        ),
    ),
    # one.google.com/about/plans
    Service(
        "google-one",
        "Google One",
        SubscriptionCategory.CLOUD,
        "#1a56c4",
        _CHECKED_2026_12_12,
        (
            Plan("basic-100-gb", _same("Basic (100 GB)"), 8_499),
            Plan("ai-plus-2-tb", _same("AI Plus (2 TB)"), 35_999),
            Plan("ai-pro-5-tb", _same("AI Pro (5 TB)"), 86_999),
        ),
    ),
    # chatgpt.com/tr-TR/pricing lists prices in US dollars only.
    Service(
        "chatgpt",
        "ChatGPT",
        SubscriptionCategory.AI,
        "#0f766e",
        _CHECKED_2026_12_12,
        (
            Plan("go", _same("Go"), None),
            Plan("plus", _same("Plus"), None),
            Plan("pro", _same("Pro"), None),
        ),
    ),
)

_SERVICES = {service.id: service for service in CATALOGUE}


def find_service(service_id: str) -> Service | None:
    return _SERVICES.get(service_id)


def find_plan(service: Service, plan_id: str) -> Plan | None:
    return next((plan for plan in service.plans if plan.id == plan_id), None)
