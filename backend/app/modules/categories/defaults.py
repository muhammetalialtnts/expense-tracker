"""The categories every new user starts with. Users can rename, recolour or delete them freely."""

from dataclasses import dataclass

from app.models.category import CategoryKind


@dataclass(frozen=True)
class DefaultCategory:
    name: str
    kind: CategoryKind
    color: str
    icon: str


DEFAULT_CATEGORIES: tuple[DefaultCategory, ...] = (
    DefaultCategory("Food", CategoryKind.EXPENSE, "#f97316", "utensils"),
    DefaultCategory("Transport", CategoryKind.EXPENSE, "#0ea5e9", "car"),
    DefaultCategory("Rent", CategoryKind.EXPENSE, "#8b5cf6", "house"),
    DefaultCategory("Utilities", CategoryKind.EXPENSE, "#eab308", "plug"),
    DefaultCategory("Subscriptions", CategoryKind.EXPENSE, "#ec4899", "repeat"),
    DefaultCategory("Entertainment", CategoryKind.EXPENSE, "#a855f7", "clapperboard"),
    DefaultCategory("Health", CategoryKind.EXPENSE, "#ef4444", "heart-pulse"),
    DefaultCategory("Shopping", CategoryKind.EXPENSE, "#14b8a6", "shopping-bag"),
    DefaultCategory("Other", CategoryKind.EXPENSE, "#64748b", "circle-ellipsis"),
    DefaultCategory("Salary", CategoryKind.INCOME, "#22c55e", "banknote"),
    DefaultCategory("Other", CategoryKind.INCOME, "#10b981", "circle-ellipsis"),
)
