"""The categories every new user starts with. Users can rename, recolour or delete them freely.

Names exist in English and Turkish; sign-up picks one. The subscription categories come from the
subscription catalogue's templates (including "Subscriptions", its "other" one), so a subscription
added later finds them by name instead of creating a second one.
"""

from dataclasses import dataclass

from app.domain.localization import LocalizedName
from app.models.category import CategoryKind
from app.modules.subscriptions.catalogue import CATEGORY_TEMPLATES


@dataclass(frozen=True)
class DefaultCategory:
    name: LocalizedName
    kind: CategoryKind
    color: str
    icon: str


_BASIC_CATEGORIES: tuple[DefaultCategory, ...] = (
    DefaultCategory(LocalizedName("Food", "Yemek"), CategoryKind.EXPENSE, "#f97316", "utensils"),
    DefaultCategory(LocalizedName("Transport", "Ulaşım"), CategoryKind.EXPENSE, "#0ea5e9", "car"),
    DefaultCategory(LocalizedName("Rent", "Kira"), CategoryKind.EXPENSE, "#8b5cf6", "house"),
    DefaultCategory(
        LocalizedName("Utilities", "Faturalar"), CategoryKind.EXPENSE, "#eab308", "plug"
    ),
    DefaultCategory(
        LocalizedName("Entertainment", "Eğlence"), CategoryKind.EXPENSE, "#a855f7", "clapperboard"
    ),
    DefaultCategory(
        LocalizedName("Health", "Sağlık"), CategoryKind.EXPENSE, "#ef4444", "heart-pulse"
    ),
    DefaultCategory(
        LocalizedName("Shopping", "Alışveriş"), CategoryKind.EXPENSE, "#14b8a6", "shopping-bag"
    ),
    DefaultCategory(
        LocalizedName("Other", "Diğer"), CategoryKind.EXPENSE, "#64748b", "circle-ellipsis"
    ),
    DefaultCategory(LocalizedName("Salary", "Maaş"), CategoryKind.INCOME, "#22c55e", "banknote"),
    DefaultCategory(
        LocalizedName("Other", "Diğer"), CategoryKind.INCOME, "#10b981", "circle-ellipsis"
    ),
)

_SUBSCRIPTION_CATEGORIES: tuple[DefaultCategory, ...] = tuple(
    DefaultCategory(template.name, CategoryKind.EXPENSE, template.color, template.icon)
    for template in CATEGORY_TEMPLATES.values()
)

DEFAULT_CATEGORIES: tuple[DefaultCategory, ...] = _BASIC_CATEGORIES + _SUBSCRIPTION_CATEGORIES
