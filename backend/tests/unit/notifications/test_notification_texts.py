from datetime import date
from typing import Any

import pytest

from app.domain.localization import Language
from app.models import Notification, NotificationKind
from app.modules.notifications.texts import describe


def notification(kind: NotificationKind, **facts: Any) -> Notification:
    values: dict[str, Any] = {
        "subject": "Food",
        "actor_name": "Bob",
        "amount_minor": 12_000,
        "limit_minor": 10_000,
        "currency": "TRY",
        "event_date": date(2026, 1, 1),
    }
    return Notification(kind=kind, **{**values, **facts})


@pytest.mark.parametrize("language", Language)
@pytest.mark.parametrize("kind", NotificationKind)
def test_every_kind_has_words_in_every_language(kind: NotificationKind, language: Language) -> None:
    title, body = describe(notification(kind), language)

    assert title
    assert body
    assert "{" not in title + body


def test_says_how_far_a_budget_is_over() -> None:
    title, body = describe(notification(NotificationKind.BUDGET_EXCEEDED), Language.TR)

    assert title == "Bütçe aşıldı: Food"
    assert body == (
        "Ocak 2026 için belirlediğin sınır ₺100,00, harcaman ₺120,00. Sınırı ₺20,00 aştın."
    )


def test_somebody_joining_has_no_amount() -> None:
    joined = notification(
        NotificationKind.HOUSEHOLD_MEMBER_JOINED,
        subject="Our {home}\n",
        amount_minor=None,
        limit_minor=None,
        currency=None,
    )

    assert describe(joined, Language.EN) == (
        "Bob joined your household",
        "You can now split expenses with them in Our {home}.",
    )
