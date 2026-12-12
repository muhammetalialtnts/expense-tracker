import re

import pytest

from app.domain.money import CURRENCY_EXPONENTS
from app.models.category import CATEGORY_NAME_MAX_LENGTH, COLOR_PATTERN, ICON_PATTERN
from app.models.recurring_payment import CATALOGUE_ID_MAX_LENGTH
from app.modules.subscriptions.catalogue import (
    CATALOGUE,
    CATALOGUE_CURRENCY,
    CATEGORY_TEMPLATES,
    Service,
    SubscriptionCategory,
    find_plan,
    find_service,
)

WHITE_LUMINANCE = 1.0
#: WCAG AA for normal text.
MIN_CONTRAST = 4.5


def _luminance(color: str) -> float:
    channels = [int(color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    linear = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels]
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]


@pytest.mark.parametrize("service", CATALOGUE, ids=lambda service: service.id)
def test_services_are_well_formed(service: Service) -> None:
    plan_ids = [plan.id for plan in service.plans]
    assert plan_ids
    assert len(set(plan_ids)) == len(plan_ids)
    assert all(len(item) <= CATALOGUE_ID_MAX_LENGTH for item in (service.id, *plan_ids))
    assert all(plan.amount_minor is None or plan.amount_minor > 0 for plan in service.plans)
    contrast = (WHITE_LUMINANCE + 0.05) / (_luminance(service.color) + 0.05)
    assert contrast >= MIN_CONTRAST


def test_service_ids_are_unique() -> None:
    assert len({service.id for service in CATALOGUE}) == len(CATALOGUE)
    assert CATALOGUE_CURRENCY in CURRENCY_EXPONENTS


def test_every_category_has_a_valid_template() -> None:
    assert set(CATEGORY_TEMPLATES) == set(SubscriptionCategory)
    for template in CATEGORY_TEMPLATES.values():
        assert re.fullmatch(COLOR_PATTERN, template.color)
        assert re.fullmatch(ICON_PATTERN, template.icon)
        assert all(0 < len(name) <= CATEGORY_NAME_MAX_LENGTH for name in template.name.all())


def test_lookups() -> None:
    netflix = find_service("netflix")
    assert netflix is not None
    standard = find_plan(netflix, "standard")
    assert standard is not None
    assert standard.amount_minor == 38_999
    assert find_plan(netflix, "gold") is None
    assert find_service("myspace") is None
