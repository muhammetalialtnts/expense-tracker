import uuid
from enum import StrEnum

from sqlalchemy import CheckConstraint, Enum, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

CATEGORY_NAME_MAX_LENGTH = 50
CATEGORY_ICON_MAX_LENGTH = 50
CATEGORY_KIND_MAX_LENGTH = 10
COLOR_PATTERN = "^#[0-9a-f]{6}$"
# Icon names follow lucide's kebab-case naming (e.g. "shopping-bag"), the icon set the UI uses.
ICON_PATTERN = "^[a-z0-9]+(-[a-z0-9]+)*$"


class CategoryKind(StrEnum):
    EXPENSE = "expense"
    INCOME = "income"


class Category(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "categories"
    __table_args__ = (
        # One name per kind and level: "Other" may exist for both expenses and income, and
        # "Food > Other" next to a top-level "Other". NULLS NOT DISTINCT makes top-level names
        # (parent_id IS NULL) collide with each other too.
        UniqueConstraint(
            "user_id", "kind", "parent_id", "name", postgresql_nulls_not_distinct=True
        ),
        CheckConstraint(f"color ~ '{COLOR_PATTERN}'", name="color_hex"),
        CheckConstraint(f"icon ~ '{ICON_PATTERN}'", name="icon_name"),
        CheckConstraint("char_length(btrim(name)) > 0", name="name_not_blank"),
        CheckConstraint("parent_id IS NULL OR parent_id <> id", name="not_own_parent"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
    )
    # Default NO ACTION, checked at the end of each statement: deleting a parent that still has
    # subcategories fails (the service checks first, with a clear error), while deleting a user
    # cascades to parents and children in one statement. RESTRICT would fail that cascade.
    parent_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("categories.id"),
        index=True,
    )
    name: Mapped[str] = mapped_column(String(CATEGORY_NAME_MAX_LENGTH))
    kind: Mapped[CategoryKind] = mapped_column(
        Enum(
            CategoryKind,
            native_enum=False,
            create_constraint=True,
            length=CATEGORY_KIND_MAX_LENGTH,
            values_callable=lambda members: [member.value for member in members],
            name="kind",
        )
    )
    color: Mapped[str] = mapped_column(String(7))
    icon: Mapped[str] = mapped_column(String(CATEGORY_ICON_MAX_LENGTH))
