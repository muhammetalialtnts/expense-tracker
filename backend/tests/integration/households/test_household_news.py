"""Notifications about what other people in a household did."""

from datetime import timedelta
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import SharedExpense
from tests.integration.households.conftest import (
    HOUSEHOLDS,
    TRANSACTIONS,
    Home,
    Trio,
    create_household,
    equal_split,
    get_json,
    join,
    new_expense,
    own_account,
    put_split,
    settle,
)
from tests.support.clock import FrozenClock

NOTIFICATIONS = "/api/v1/notifications"


async def _news(client: AsyncClient, kind: str = "household_") -> list[dict[str, Any]]:
    data = (await get_json(client, NOTIFICATIONS))["data"]
    return [item for item in data if item["kind"].startswith(kind)]


def _bob_pays_ada(home: Home | Trio) -> dict[str, Any]:
    return {
        "from_member_id": home.bob,
        "to_member_id": home.ada,
        "amount_minor": 2500,
        "currency": "USD",
    }


async def test_the_receiver_hears_about_a_payment_and_the_recorder_does_not(
    home: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    await settle(bob, home.id, _bob_pays_ada(home))

    [item] = await _news(ada, "household_payment")
    assert item["kind"] == "household_payment_received"
    assert (item["actor_name"], item["subject"]) == ("Bob", "Home")
    assert (item["amount_minor"], item["currency"], item["household_id"]) == (2500, "USD", home.id)
    assert await _news(bob, "household_payment") == []


async def test_the_payer_hears_about_a_payment_the_receiver_recorded(
    home: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    await settle(ada, home.id, _bob_pays_ada(home))

    [item] = await _news(bob, "household_payment")
    assert (item["kind"], item["actor_name"]) == ("household_payment_sent", "Ada")


async def test_a_bystander_hears_nothing_about_a_payment(
    trio: Trio, bob: AsyncClient, cem: AsyncClient
) -> None:
    await settle(bob, trio.id, _bob_pays_ada(trio))

    assert await _news(cem, "household_payment") == []


async def test_a_payment_already_in_the_account_does_not_notify(
    home: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    paid = (await settle(bob, home.id, _bob_pays_ada(home))).json()
    await ada.post(
        f"{HOUSEHOLDS}/{home.id}/settlements/{paid['id']}/account",
        json={"account_id": await own_account(ada)},
    )

    assert await _news(ada, "household_payment") == []


async def test_a_deleted_payment_takes_its_notification_along(
    home: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    paid = (await settle(bob, home.id, _bob_pays_ada(home))).json()
    assert len(await _news(ada, "household_payment")) == 1

    await bob.delete(f"{HOUSEHOLDS}/{home.id}/settlements/{paid['id']}")

    assert await _news(ada, "household_payment") == []


async def test_a_payment_notifies_once_even_after_the_notification_is_deleted(
    home: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    await settle(bob, home.id, _bob_pays_ada(home))
    [item] = await _news(ada, "household_payment")

    await ada.delete(f"{NOTIFICATIONS}/{item['id']}")

    assert await _news(ada, "household_payment") == []


async def test_an_expense_split_with_you_notifies_with_your_share_and_nothing_private(
    trio: Trio, ada: AsyncClient, bob: AsyncClient, cem: AsyncClient
) -> None:
    transaction_id = await new_expense(ada, 5000)
    await put_split(ada, transaction_id, equal_split(trio.id, [trio.ada, trio.bob], "Groceries"))

    [item] = await _news(bob, "household_expense")
    assert (item["actor_name"], item["subject"]) == ("Ada", "Groceries")
    assert (item["amount_minor"], item["limit_minor"]) == (2500, 5000)
    assert "Secret Shop" not in str(item)
    assert "private note" not in str(item)
    assert await _news(ada, "household_expense") == []
    assert await _news(cem, "household_expense") == []


async def test_removing_the_split_removes_the_notification(
    home: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    transaction_id = await new_expense(ada, 5000)
    await put_split(ada, transaction_id, equal_split(home.id, [home.ada, home.bob]))
    assert len(await _news(bob, "household_expense")) == 1

    await ada.delete(f"{TRANSACTIONS}/{transaction_id}")

    assert await _news(bob, "household_expense") == []


@pytest.mark.parametrize(("days", "expected"), [(29, 1), (31, 0)])
async def test_only_recent_expenses_are_news(
    home: Home,
    ada: AsyncClient,
    bob: AsyncClient,
    clock: FrozenClock,
    db_session: AsyncSession,
    days: int,
    expected: int,
) -> None:
    await put_split(ada, await new_expense(ada, 5000), equal_split(home.id, [home.ada, home.bob]))
    # The database sets `created_at` with its own clock.
    created_at = clock.now() - timedelta(days=days)
    await db_session.execute(update(SharedExpense).values(created_at=created_at))
    await db_session.commit()

    assert len(await _news(bob, "household_expense")) == expected


async def test_everyone_already_there_hears_who_joined(
    ada: AsyncClient, bob: AsyncClient, clock: FrozenClock
) -> None:
    created = await create_household(ada)
    clock.advance(timedelta(minutes=1))
    await join(ada, bob, created["id"])

    [item] = await _news(ada)
    assert (item["kind"], item["actor_name"], item["subject"]) == (
        "household_member_joined",
        "Bob",
        "Home",
    )
    assert (item["amount_minor"], item["currency"]) == (None, None)
    assert await _news(bob) == []


async def test_someone_who_left_hears_nothing_new(
    trio: Trio, ada: AsyncClient, bob: AsyncClient
) -> None:
    await bob.post(f"{HOUSEHOLDS}/{trio.id}/leave")
    transaction_id = await new_expense(ada, 5000)
    await put_split(ada, transaction_id, equal_split(trio.id, [trio.ada, trio.cem]))

    assert await _news(bob, "household_expense") == []
