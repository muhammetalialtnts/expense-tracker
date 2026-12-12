"""When a catalogue price differs from what a subscription pays.

The catalogue is patched, so these tests don't break when the real prices change. Payments are
created by the API, so their `created_at` is the real clock; each test moves it explicitly."""

import uuid
from datetime import UTC, date, datetime
from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.schedule import Frequency
from app.models import RecurringPayment
from app.modules.subscriptions.catalogue import (
    LocalizedName,
    Plan,
    Service,
    SubscriptionCategory,
)
from tests.integration.conftest import Book, post_json
from tests.integration.notifications.test_notifications_api import (
    NOTIFICATIONS,
    get_notifications,
)
from tests.integration.recurring.conftest import RECURRING

CHECKED_ON = date(2026, 1, 10)
ADDED_BEFORE_CHECK = datetime(2026, 1, 1, 12, tzinfo=UTC)
ADDED_AFTER_CHECK = datetime(2026, 1, 12, 12, tzinfo=UTC)
PRICE = 10_000
# Not due yet, so that no "payment due" notification gets in the way.
START_DATE = "2026-03-01"


async def kinds(client: AsyncClient) -> list[str]:
    return sorted(item["kind"] for item in await get_notifications(client))


def make_service(
    *, price: int | None = PRICE, checked_on: date = CHECKED_ON, **plan: Any
) -> Service:
    return Service(
        "netflix",
        "Test TV",
        SubscriptionCategory.STREAMING,
        "#000000",
        checked_on,
        (Plan("basic", LocalizedName("Basic", "Temel"), price, **plan),),
    )


class Catalogue:
    """The service the events find, replaceable in a test."""

    def __init__(self, service: Service | None) -> None:
        self.service = service


@pytest.fixture
def catalogue(monkeypatch: pytest.MonkeyPatch) -> Catalogue:
    current = Catalogue(make_service())

    def find_service(service_id: str) -> Service | None:
        found = current.service
        return found if found is not None and found.id == service_id else None

    monkeypatch.setattr("app.modules.notifications.events.find_service", find_service)
    return current


@pytest.fixture
async def lira(ada: AsyncClient) -> str:
    account = await post_json(
        ada, "/api/v1/accounts", {"name": "Lira", "type": "bank", "currency": "TRY"}
    )
    return str(account["id"])


async def subscribe(
    client: AsyncClient,
    db_session: AsyncSession,
    account_id: str,
    *,
    amount_minor: int = 9_000,
    added_at: datetime = ADDED_BEFORE_CHECK,
    **overrides: Any,
) -> dict[str, Any]:
    """A subscription to the catalogue's Basic plan, as if it was added at `added_at`."""
    body = {
        "service_id": "netflix",
        "plan_id": "basic",
        "language": "en",
        "name": "Test TV",
        "account_id": account_id,
        "amount_minor": amount_minor,
        "frequency": "monthly",
        "start_date": START_DATE,
        **overrides,
    }
    payment = await post_json(client, "/api/v1/subscriptions", body)
    await set_added_at(db_session, payment["id"], added_at)
    return payment


async def set_added_at(db_session: AsyncSession, payment_id: str, added_at: datetime) -> None:
    await db_session.execute(
        update(RecurringPayment)
        .where(RecurringPayment.id == uuid.UUID(payment_id))
        .values(created_at=added_at)
    )
    await db_session.commit()


async def test_a_different_price_notifies_with_the_facts(
    ada: AsyncClient, db_session: AsyncSession, lira: str, catalogue: Catalogue
) -> None:
    payment = await subscribe(ada, db_session, lira)

    [found] = await get_notifications(ada)

    assert found["kind"] == "price_changed"
    assert found["recurring_payment_id"] == payment["id"]
    assert found["subject"] == "Test TV"
    assert (found["amount_minor"], found["limit_minor"]) == (9_000, PRICE)
    assert (found["currency"], found["event_date"]) == ("TRY", "2026-01-10")


async def test_it_notifies_once_also_after_it_was_read_or_deleted(
    ada: AsyncClient, db_session: AsyncSession, lira: str, catalogue: Catalogue
) -> None:
    await subscribe(ada, db_session, lira)
    [found] = await get_notifications(ada)

    await ada.post(f"{NOTIFICATIONS}/{found['id']}/read")
    assert await kinds(ada) == ["price_changed"]
    await ada.delete(f"{NOTIFICATIONS}/{found['id']}")

    assert await kinds(ada) == []


async def test_a_newer_price_notifies_again(
    ada: AsyncClient, db_session: AsyncSession, lira: str, catalogue: Catalogue
) -> None:
    await subscribe(ada, db_session, lira)
    assert await kinds(ada) == ["price_changed"]

    catalogue.service = make_service(price=12_000, checked_on=date(2026, 1, 14))

    found = await get_notifications(ada)
    assert sorted(item["limit_minor"] for item in found) == [PRICE, 12_000]


async def test_it_stops_once_the_payment_has_the_price(
    ada: AsyncClient, db_session: AsyncSession, lira: str, catalogue: Catalogue
) -> None:
    payment = await subscribe(ada, db_session, lira)
    await ada.patch(f"{RECURRING}/{payment['id']}", json={"amount_minor": PRICE})

    assert await kinds(ada) == []


async def test_an_equal_price_does_not_notify(
    ada: AsyncClient, db_session: AsyncSession, lira: str, catalogue: Catalogue
) -> None:
    await subscribe(ada, db_session, lira, amount_minor=PRICE)

    assert await kinds(ada) == []


@pytest.mark.parametrize(
    "plan",
    [{"price": None}, {"frequency": Frequency.YEARLY}, {"interval": 2}],
    ids=["unknown price", "other frequency", "other interval"],
)
async def test_a_price_that_cannot_be_compared_does_not_notify(
    ada: AsyncClient,
    db_session: AsyncSession,
    lira: str,
    catalogue: Catalogue,
    plan: dict[str, Any],
) -> None:
    catalogue.service = make_service(**plan)
    await subscribe(ada, db_session, lira)

    assert await kinds(ada) == []


async def test_another_currency_does_not_notify(
    ada: AsyncClient, db_session: AsyncSession, book: Book, catalogue: Catalogue
) -> None:
    await subscribe(ada, db_session, book.bank)

    assert await kinds(ada) == []


async def test_a_service_of_the_users_own_does_not_notify(
    ada: AsyncClient, db_session: AsyncSession, lira: str, catalogue: Catalogue
) -> None:
    own = {"service_id": None, "plan_id": None, "category": "streaming"}
    await subscribe(ada, db_session, lira, **own)

    assert await kinds(ada) == []


async def test_paused_and_ended_subscriptions_do_not_notify(
    ada: AsyncClient, db_session: AsyncSession, lira: str, catalogue: Catalogue
) -> None:
    paused = await subscribe(ada, db_session, lira)
    await ada.post(f"{RECURRING}/{paused['id']}/pause")
    ended = await subscribe(ada, db_session, lira, start_date="2026-01-15")
    await ada.patch(f"{RECURRING}/{ended['id']}", json={"end_date": "2026-01-15"})
    await ada.post(f"{RECURRING}/{ended['id']}/pay")
    assert (await ada.get(f"{RECURRING}/{ended['id']}")).json()["status"] == "ended"

    assert await kinds(ada) == []


async def test_ids_that_left_the_catalogue_do_not_cause_errors(
    ada: AsyncClient, db_session: AsyncSession, lira: str, catalogue: Catalogue
) -> None:
    await subscribe(ada, db_session, lira)
    catalogue.service = None

    assert await kinds(ada) == []

    catalogue.service = Service(
        "netflix", "Test TV", SubscriptionCategory.STREAMING, "#000000", CHECKED_ON, ()
    )
    assert await kinds(ada) == []


async def test_another_user_sees_nothing(
    ada: AsyncClient, bob: AsyncClient, db_session: AsyncSession, lira: str, catalogue: Catalogue
) -> None:
    await subscribe(ada, db_session, lira)

    assert await kinds(ada) == ["price_changed"]
    assert await kinds(bob) == []


async def test_an_amount_typed_after_the_prices_were_checked_is_the_users_choice(
    ada: AsyncClient, db_session: AsyncSession, lira: str, catalogue: Catalogue
) -> None:
    await subscribe(ada, db_session, lira, added_at=ADDED_AFTER_CHECK)

    assert await kinds(ada) == []


async def test_a_subscription_added_before_a_new_check_is_compared_again(
    ada: AsyncClient, db_session: AsyncSession, lira: str, catalogue: Catalogue
) -> None:
    await subscribe(ada, db_session, lira, added_at=ADDED_AFTER_CHECK)
    assert await kinds(ada) == []

    catalogue.service = make_service(checked_on=date(2026, 1, 14))

    assert await kinds(ada) == ["price_changed"]


async def test_the_day_is_the_users_own(
    ada: AsyncClient, db_session: AsyncSession, lira: str, catalogue: Catalogue
) -> None:
    """Added 21:30 UTC on the 9th is already the 10th in Istanbul: after the check."""
    await ada.patch("/api/v1/me", json={"timezone": "Europe/Istanbul"})
    added_at = datetime(2026, 1, 9, 21, 30, tzinfo=UTC)
    await subscribe(ada, db_session, lira, added_at=added_at)

    assert await kinds(ada) == []


async def test_updating_the_amount_changes_future_payments_only(
    ada: AsyncClient, db_session: AsyncSession, lira: str, catalogue: Catalogue
) -> None:
    payment = await subscribe(ada, db_session, lira)
    paid = await ada.post(f"{RECURRING}/{payment['id']}/pay")
    assert paid.status_code == HTTPStatus.CREATED

    response = await ada.patch(f"{RECURRING}/{payment['id']}", json={"amount_minor": PRICE})

    assert response.json()["amount_minor"] == PRICE
    transactions = await ada.get("/api/v1/transactions")
    assert [item["amount_minor"] for item in transactions.json()["data"]] == [9_000]
