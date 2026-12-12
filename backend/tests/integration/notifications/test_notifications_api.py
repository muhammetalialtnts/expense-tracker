"""Which events notify, and what the user can do with the notifications.

Today is 2026-01-15 (UTC) unless a test moves the clock."""

import uuid
from datetime import timedelta
from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.jobs.recurring import post_due_payments
from tests.integration.budgets.conftest import BUDGETS, make_budget, spend
from tests.integration.conftest import Book, post_json
from tests.integration.recurring.conftest import RECURRING, make_payment
from tests.support.clock import FrozenClock

NOTIFICATIONS = "/api/v1/notifications"
SUBSCRIPTIONS = "/api/v1/subscriptions"
TODAY = "2026-01-15"


async def get_notifications(client: AsyncClient) -> list[dict[str, Any]]:
    response = await client.get(NOTIFICATIONS)
    assert response.status_code == HTTPStatus.OK, response.text
    data: list[dict[str, Any]] = response.json()["data"]
    return data


async def kinds(client: AsyncClient) -> list[str]:
    return sorted(item["kind"] for item in await get_notifications(client))


async def unread_count(client: AsyncClient) -> int:
    response = await client.get(f"{NOTIFICATIONS}/unread-count")
    assert response.status_code == HTTPStatus.OK, response.text
    return int(response.json()["unread_count"])


async def subscribe(client: AsyncClient, account_id: str, **overrides: Any) -> dict[str, Any]:
    body = {
        "category": "streaming",
        "language": "en",
        "name": "Cinema club",
        "account_id": account_id,
        "amount_minor": 1500,
        "frequency": "monthly",
        "start_date": TODAY,
        **overrides,
    }
    return await post_json(client, SUBSCRIPTIONS, body)


async def pay(client: AsyncClient, payment_id: str, **body: Any) -> None:
    response = await client.post(f"{RECURRING}/{payment_id}/pay", json=body)
    assert response.status_code == HTTPStatus.CREATED, response.text


# --- budgets ---------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("spent_minor", "expected"),
    [
        (7_999, []),
        (8_000, ["budget_almost_used"]),
        (9_999, ["budget_almost_used"]),
        (10_000, ["budget_limit_reached"]),
        (10_001, ["budget_exceeded"]),
    ],
)
async def test_a_budget_notifies_at_its_highest_level(
    ada: AsyncClient, book: Book, spent_minor: int, expected: list[str]
) -> None:
    await make_budget(ada, book)
    await spend(ada, book.wallet, book.food, spent_minor, TODAY)

    assert await kinds(ada) == expected


async def test_a_budget_notification_has_the_facts(ada: AsyncClient, book: Book) -> None:
    budget = await make_budget(ada, book)
    await spend(ada, book.wallet, book.food, 12_000, TODAY)

    [found] = await get_notifications(ada)

    assert found["budget_id"] == budget["id"]
    assert found["subject"] == "Food"
    assert (found["amount_minor"], found["limit_minor"]) == (12_000, 10_000)
    assert (found["currency"], found["event_date"]) == ("USD", "2026-01-01")
    assert found["recurring_payment_id"] is None
    assert found["read_at"] is None


async def test_each_level_notifies_once(ada: AsyncClient, book: Book) -> None:
    await make_budget(ada, book)
    await spend(ada, book.wallet, book.food, 8_500, TODAY)
    assert await kinds(ada) == ["budget_almost_used"]

    await spend(ada, book.wallet, book.food, 500, TODAY)
    assert await kinds(ada) == ["budget_almost_used"]

    await spend(ada, book.wallet, book.food, 5_000, TODAY)
    assert await kinds(ada) == ["budget_almost_used", "budget_exceeded"]


async def test_a_changed_limit_can_notify_again(ada: AsyncClient, book: Book) -> None:
    budget = await make_budget(ada, book)
    await spend(ada, book.wallet, book.food, 10_500, TODAY)
    assert await kinds(ada) == ["budget_exceeded"]

    await ada.patch(f"{BUDGETS}/{budget['id']}", json={"amount_minor": 20_000})
    assert await kinds(ada) == ["budget_exceeded"]
    await spend(ada, book.wallet, book.food, 10_000, TODAY)

    assert await kinds(ada) == ["budget_exceeded", "budget_exceeded"]


async def test_other_months_budgets_do_not_notify(ada: AsyncClient, book: Book) -> None:
    await make_budget(ada, book, month="2025-12")
    await spend(ada, book.wallet, book.food, 12_000, "2025-12-20")

    assert await kinds(ada) == []


async def test_a_repeating_budget_notifies_without_opening_the_budgets_page(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    await make_budget(ada, book, repeats=True)
    clock.advance(timedelta(days=20))  # 2026-02-04
    await spend(ada, book.wallet, book.food, 10_000, "2026-02-04")

    [found] = await get_notifications(ada)

    assert (found["kind"], found["event_date"]) == ("budget_limit_reached", "2026-02-01")


async def test_a_notification_outlives_its_budget(ada: AsyncClient, book: Book) -> None:
    budget = await make_budget(ada, book)
    await spend(ada, book.wallet, book.food, 12_000, TODAY)
    await get_notifications(ada)

    await ada.delete(f"{BUDGETS}/{budget['id']}")

    [found] = await get_notifications(ada)
    assert (found["budget_id"], found["subject"]) == (None, "Food")


# --- payments --------------------------------------------------------------------------------


async def test_a_payment_notifies_on_its_due_day(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    payment = await make_payment(ada, book, auto_post=False, start_date="2026-01-16")
    assert await kinds(ada) == []

    clock.advance(timedelta(days=1))

    [found] = await get_notifications(ada)
    assert found["kind"] == "payment_due"
    assert found["recurring_payment_id"] == payment["id"]
    assert (found["subject"], found["amount_minor"]) == ("Rent", 1200)
    assert found["event_date"] == "2026-01-16"
    assert found["limit_minor"] is None


async def test_a_due_payment_missed_on_the_day_notifies_once(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    await make_payment(ada, book, auto_post=False, start_date="2026-01-16")
    clock.advance(timedelta(days=4))

    await get_notifications(ada)
    clock.advance(timedelta(days=1))

    [found] = await get_notifications(ada)
    assert found["event_date"] == "2026-01-16"


async def test_today_is_the_users_own_day(ada: AsyncClient, book: Book, clock: FrozenClock) -> None:
    await make_payment(ada, book, auto_post=False, start_date="2026-01-16")
    clock.advance(timedelta(hours=10))  # 22:00 UTC, already the 16th in Istanbul
    assert await kinds(ada) == []

    response = await ada.patch("/api/v1/me", json={"timezone": "Europe/Istanbul"})
    assert response.status_code == HTTPStatus.OK, response.text

    assert await kinds(ada) == ["payment_due"]


async def test_paused_and_paid_payments_do_not_notify(ada: AsyncClient, book: Book) -> None:
    paused = await make_payment(ada, book, auto_post=False, start_date=TODAY)
    await ada.post(f"{RECURRING}/{paused['id']}/pause")
    paid = await make_payment(ada, book, auto_post=False, start_date=TODAY)
    await pay(ada, paid["id"])

    assert await kinds(ada) == []


async def test_an_automatic_payment_notifies_once_it_is_posted(
    ada: AsyncClient, book: Book, db_session: AsyncSession, clock: FrozenClock
) -> None:
    payment = await make_payment(ada, book, auto_post=True, start_date=TODAY)
    assert await kinds(ada) == []

    await post_due_payments(db_session, clock)
    await post_due_payments(db_session, clock)
    await db_session.commit()

    [found] = await get_notifications(ada)
    assert (found["kind"], found["event_date"]) == ("payment_posted", TODAY)
    assert found["recurring_payment_id"] == payment["id"]


# --- subscription renewal reminders ----------------------------------------------------------


@pytest.mark.parametrize(
    ("start_date", "expected"),
    [
        ("2026-01-19", []),  # 4 days: too early
        ("2026-01-18", ["subscription_renewal"]),  # 3 days
        ("2026-01-17", ["subscription_renewal"]),
        ("2026-01-16", ["subscription_renewal"]),  # 1 day
        ("2026-01-15", []),  # the due day: payment_due takes over
    ],
)
async def test_a_subscription_reminds_one_to_three_days_before_it_renews(
    ada: AsyncClient, book: Book, start_date: str, expected: list[str]
) -> None:
    await subscribe(ada, book.bank, start_date=start_date)

    found = await kinds(ada)

    # On the due day the unpaid subscription is due instead.
    assert found == (["payment_due"] if start_date == TODAY else expected)


async def test_a_renewal_reminder_has_the_facts(ada: AsyncClient, book: Book) -> None:
    subscription = await subscribe(ada, book.bank, start_date="2026-01-17")

    [found] = await get_notifications(ada)

    assert found["kind"] == "subscription_renewal"
    assert found["recurring_payment_id"] == subscription["id"]
    assert (found["subject"], found["amount_minor"], found["currency"]) == (
        "Cinema club",
        1500,
        "USD",
    )
    assert (found["event_date"], found["limit_minor"], found["read_at"]) == (
        "2026-01-17",
        None,
        None,
    )


async def test_the_reminder_counts_days_across_a_month_end(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    await subscribe(ada, book.bank, start_date="2026-02-02")
    clock.advance(timedelta(days=15))  # 2026-01-30: 3 days to go
    assert await kinds(ada) == ["subscription_renewal"]


async def test_the_reminder_follows_the_users_own_day(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    await subscribe(ada, book.bank, start_date="2026-01-19")
    clock.advance(timedelta(hours=10))  # 22:00 UTC, already the 16th in Istanbul
    assert await kinds(ada) == []

    response = await ada.patch("/api/v1/me", json={"timezone": "Europe/Istanbul"})
    assert response.status_code == HTTPStatus.OK, response.text

    assert await kinds(ada) == ["subscription_renewal"]


async def test_paused_ended_and_plain_payments_do_not_remind(ada: AsyncClient, book: Book) -> None:
    soon = "2026-01-17"
    paused = await subscribe(ada, book.bank, start_date=soon)
    await ada.post(f"{RECURRING}/{paused['id']}/pause")
    ended = await subscribe(ada, book.bank, start_date=soon)
    await ada.patch(f"{RECURRING}/{ended['id']}", json={"end_date": soon})
    await pay(ada, ended["id"])  # its last payment: nothing is due any more
    await make_payment(ada, book, auto_post=False, start_date=soon)

    assert await kinds(ada) == []


async def test_an_automatic_subscription_reminds_before_it_is_posted(
    ada: AsyncClient, book: Book, db_session: AsyncSession, clock: FrozenClock
) -> None:
    await subscribe(ada, book.bank, start_date="2026-01-17", auto_post=True)
    assert await kinds(ada) == ["subscription_renewal"]

    clock.advance(timedelta(days=2))
    await post_due_payments(db_session, clock)
    await db_session.commit()

    assert await kinds(ada) == ["payment_posted", "subscription_renewal"]


async def test_a_reminder_comes_once_also_after_it_is_deleted(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    await subscribe(ada, book.bank, start_date="2026-01-17")
    [found] = await get_notifications(ada)
    await ada.post(f"{NOTIFICATIONS}/{found['id']}/read")
    assert await kinds(ada) == ["subscription_renewal"]
    assert await unread_count(ada) == 0

    await ada.delete(f"{NOTIFICATIONS}/{found['id']}")
    clock.advance(timedelta(days=1))

    assert await kinds(ada) == []


async def test_the_next_renewal_reminds_again(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    subscription = await subscribe(ada, book.bank, start_date="2026-01-17", frequency="weekly")
    await get_notifications(ada)
    clock.advance(timedelta(days=2))
    await pay(ada, subscription["id"])  # next renewal: 2026-01-24

    clock.advance(timedelta(days=4))  # 2026-01-21

    found = await get_notifications(ada)
    assert [(item["kind"], item["event_date"]) for item in found] == [
        ("subscription_renewal", "2026-01-24"),
        ("subscription_renewal", "2026-01-17"),
    ]


@pytest.mark.parametrize(
    ("frequency", "interval", "expected"),
    [
        ("daily", 1, []),
        ("daily", 3, []),
        ("daily", 4, ["subscription_renewal"]),
        ("weekly", 1, ["subscription_renewal"]),
    ],
)
async def test_short_schedules_do_not_remind_for_every_occurrence(
    ada: AsyncClient, book: Book, frequency: str, interval: int, expected: list[str]
) -> None:
    await subscribe(ada, book.bank, start_date="2026-01-17", frequency=frequency, interval=interval)

    assert await kinds(ada) == expected


async def test_another_users_subscriptions_do_not_remind(
    ada: AsyncClient, bob: AsyncClient, book: Book
) -> None:
    await subscribe(ada, book.bank, start_date="2026-01-17")

    assert await kinds(bob) == []


# --- monthly subscription summary ------------------------------------------------------------


async def test_last_months_subscriptions_are_summed_per_currency(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    cinema = await subscribe(ada, book.bank)
    music = await subscribe(ada, book.bank, name="Music club", amount_minor=500)
    euro = await subscribe(ada, book.euro, name="Euro club", amount_minor=700)
    rent = await make_payment(ada, book, auto_post=False, start_date=TODAY)
    for payment in (cinema, music, euro, rent):
        await pay(ada, payment["id"])
    assert await kinds(ada) == []

    clock.advance(timedelta(days=17))  # 2026-02-01

    found = await get_notifications(ada)
    assert {item["kind"] for item in found} == {"subscription_summary"}
    assert {item["event_date"] for item in found} == {"2026-01-01"}
    assert {item["currency"]: item["amount_minor"] for item in found} == {"USD": 2000, "EUR": 700}
    assert {item["subject"] for item in found} == {None}


async def test_a_month_without_subscriptions_has_no_summary(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    await spend(ada, book.wallet, book.food, 5_000, TODAY)
    clock.advance(timedelta(days=17))

    assert await kinds(ada) == []


# --- reading and deleting --------------------------------------------------------------------


@pytest.fixture
async def two_notifications(ada: AsyncClient, book: Book, clock: FrozenClock) -> list[str]:
    """A budget that is exceeded, and an hour later a payment that is due. Newest first."""
    await make_budget(ada, book)
    await spend(ada, book.wallet, book.food, 12_000, TODAY)
    await get_notifications(ada)
    clock.advance(timedelta(hours=1))
    await make_payment(ada, book, auto_post=False, start_date=TODAY)
    found = await get_notifications(ada)
    assert [item["kind"] for item in found] == ["payment_due", "budget_exceeded"]
    return [item["id"] for item in found]


async def test_list_is_paginated(ada: AsyncClient, two_notifications: list[str]) -> None:
    response = await ada.get(NOTIFICATIONS, params={"page": 2, "page_size": 1})

    body = response.json()
    assert [item["id"] for item in body["data"]] == two_notifications[1:]
    assert body["meta"] == {"page": 2, "page_size": 1, "total": 2}


async def test_unread_count_finds_new_events_by_itself(ada: AsyncClient, book: Book) -> None:
    assert await unread_count(ada) == 0
    await make_payment(ada, book, auto_post=False, start_date=TODAY)

    assert await unread_count(ada) == 1


async def test_get_one_leaves_it_unread(ada: AsyncClient, two_notifications: list[str]) -> None:
    response = await ada.get(f"{NOTIFICATIONS}/{two_notifications[1]}")

    assert response.status_code == HTTPStatus.OK
    assert response.json()["kind"] == "budget_exceeded"
    assert await unread_count(ada) == len(two_notifications)


async def test_mark_one_read(
    ada: AsyncClient, two_notifications: list[str], clock: FrozenClock
) -> None:
    url = f"{NOTIFICATIONS}/{two_notifications[0]}/read"
    first = await ada.post(url)
    clock.advance(timedelta(hours=1))
    second = await ada.post(url)

    assert first.status_code == HTTPStatus.OK
    assert first.json()["read_at"] is not None
    assert second.json()["read_at"] == first.json()["read_at"]
    assert await unread_count(ada) == 1


async def test_mark_all_read(ada: AsyncClient, two_notifications: list[str]) -> None:
    response = await ada.post(f"{NOTIFICATIONS}/read-all")

    assert response.status_code == HTTPStatus.NO_CONTENT
    assert await unread_count(ada) == 0
    assert len(await get_notifications(ada)) == len(two_notifications)


async def test_a_deleted_notification_does_not_come_back(
    ada: AsyncClient, two_notifications: list[str]
) -> None:
    url = f"{NOTIFICATIONS}/{two_notifications[0]}"
    response = await ada.delete(url)

    assert response.status_code == HTTPStatus.NO_CONTENT
    assert [item["id"] for item in await get_notifications(ada)] == two_notifications[1:]
    assert await unread_count(ada) == 1
    assert (await ada.delete(url)).status_code == HTTPStatus.NOT_FOUND
    assert (await ada.post(f"{url}/read")).status_code == HTTPStatus.NOT_FOUND


async def test_delete_selected_ignores_unknown_ids(
    ada: AsyncClient, two_notifications: list[str]
) -> None:
    ids = [*two_notifications, str(uuid.uuid4())]
    response = await ada.post(f"{NOTIFICATIONS}/delete", json={"ids": ids})

    assert response.status_code == HTTPStatus.NO_CONTENT
    assert await get_notifications(ada) == []


@pytest.mark.parametrize(
    "body", [{}, {"ids": []}, {"ids": ["x"]}, {"ids": [str(uuid.uuid4())] * 101}]
)
async def test_delete_selected_validates_the_ids(ada: AsyncClient, body: dict[str, Any]) -> None:
    response = await ada.post(f"{NOTIFICATIONS}/delete", json=body)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_another_users_notifications_are_out_of_reach(
    ada: AsyncClient, bob: AsyncClient, two_notifications: list[str]
) -> None:
    url = f"{NOTIFICATIONS}/{two_notifications[0]}"

    assert await get_notifications(bob) == []
    assert await unread_count(bob) == 0
    for response in (await bob.get(url), await bob.post(f"{url}/read"), await bob.delete(url)):
        assert response.status_code == HTTPStatus.NOT_FOUND
        assert response.json()["error"]["code"] == "NOTIFICATION_NOT_FOUND"
    await bob.post(f"{NOTIFICATIONS}/read-all")
    await bob.post(f"{NOTIFICATIONS}/delete", json={"ids": two_notifications})

    assert await unread_count(ada) == len(two_notifications)


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", ""),
        ("GET", "/unread-count"),
        ("POST", "/read-all"),
        ("POST", "/delete"),
        ("GET", f"/{uuid.uuid4()}"),
        ("POST", f"/{uuid.uuid4()}/read"),
        ("DELETE", f"/{uuid.uuid4()}"),
    ],
)
async def test_requires_sign_in(client: AsyncClient, method: str, path: str) -> None:
    body = {"ids": [str(uuid.uuid4())]} if path == "/delete" else None
    response = await client.request(method, f"{NOTIFICATIONS}{path}", json=body)

    assert response.status_code == HTTPStatus.UNAUTHORIZED
