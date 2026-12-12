"""Budgets that repeat every month. Today is 2026-01-15 (UTC) until a test moves the clock."""

from datetime import UTC, datetime
from http import HTTPStatus
from typing import Any

from httpx import AsyncClient

from tests.integration.budgets.conftest import BUDGETS, make_budget, spend
from tests.integration.conftest import Book, category_id
from tests.support.clock import FrozenClock
from tests.support.users import log_in


def move_to(clock: FrozenClock, *date_and_time: int) -> None:
    clock.advance(datetime(*date_and_time, tzinfo=UTC) - clock.now())  # type: ignore[arg-type,misc]


async def list_month(client: AsyncClient, month: str | None = None) -> list[dict[str, Any]]:
    response = await client.get(BUDGETS, params={"month": month} if month else None)
    assert response.status_code == HTTPStatus.OK
    budgets: list[dict[str, Any]] = response.json()["data"]
    return budgets


async def patch(client: AsyncClient, budget: dict[str, Any], **body: Any) -> dict[str, Any]:
    response = await client.patch(f"{BUDGETS}/{budget['id']}", json=body)
    assert response.status_code == HTTPStatus.OK
    updated: dict[str, Any] = response.json()
    return updated


async def amounts(client: AsyncClient, *months: str) -> list[list[int]]:
    return [[b["amount_minor"] for b in await list_month(client, month)] for month in months]


# --- new months ------------------------------------------------------------------------------


async def test_the_next_month_gets_the_same_budget_with_nothing_spent(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    january = await make_budget(ada, book, repeats=True, currency="USD")
    assert january["repeats"] is True
    await spend(ada, book.wallet, book.food, 4_000, "2026-01-10")

    move_to(clock, 2026, 2, 1)
    [february] = await list_month(ada)

    assert february["id"] != january["id"]
    assert february["month"] == "2026-02"
    assert february["category_id"] == book.food
    assert february["amount_minor"] == 10_000
    assert february["spent_minor"] == 0
    assert february["repeats"] is True


async def test_a_budget_that_does_not_repeat_stays_in_its_month(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    await make_budget(ada, book)

    move_to(clock, 2026, 2, 1)

    assert await list_month(ada) == []


async def test_future_months_are_not_created_early(ada: AsyncClient, book: Book) -> None:
    await make_budget(ada, book, repeats=True)

    assert await list_month(ada, "2026-02") == []


async def test_months_the_app_was_not_opened_in_are_filled_in(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    await make_budget(ada, book, repeats=True)

    move_to(clock, 2026, 4, 20)
    await log_in(ada, "ada@example.com")

    assert await amounts(ada, "2026-02", "2026-03", "2026-04", "2026-05") == [
        [10_000],
        [10_000],
        [10_000],
        [],
    ]


async def test_listing_again_creates_no_duplicates(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    await make_budget(ada, book, repeats=True)
    move_to(clock, 2026, 2, 1)

    first = await list_month(ada)
    second = await list_month(ada)

    assert len(first) == 1
    assert first == second


async def test_a_budget_already_set_for_the_month_is_kept(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    await make_budget(ada, book, repeats=True)
    await make_budget(ada, book, month="2026-02", amount_minor=7_000)

    move_to(clock, 2026, 3, 1)
    await log_in(ada, "ada@example.com")

    assert await amounts(ada, "2026-02", "2026-03") == [[7_000], [10_000]]


async def test_the_month_begins_in_the_users_timezone(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    await ada.patch("/api/v1/me", json={"timezone": "Asia/Tokyo"})
    await make_budget(ada, book, repeats=True)

    # 23:59 on 31 January, then midnight on 1 February, in Tokyo (UTC+9).
    move_to(clock, 2026, 1, 31, 14, 59)
    assert await list_month(ada, "2026-02") == []
    move_to(clock, 2026, 1, 31, 15, 0)
    assert [budget["month"] for budget in await list_month(ada)] == ["2026-02"]


async def test_rollover_carries_into_the_new_month(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    await make_budget(ada, book, repeats=True, rollover=True)
    await spend(ada, book.wallet, book.food, 4_000, "2026-01-10")

    move_to(clock, 2026, 2, 1)
    [february] = await list_month(ada)

    assert february["rollover"] is True
    assert february["carried_over_minor"] == 6_000


# --- turning it on and off -------------------------------------------------------------------


async def test_it_can_be_turned_on_later(ada: AsyncClient, book: Book, clock: FrozenClock) -> None:
    budget = await make_budget(ada, book)

    assert (await patch(ada, budget, repeats=True))["repeats"] is True

    move_to(clock, 2026, 2, 1)
    assert len(await list_month(ada)) == 1


async def test_turning_on_an_old_budget_skips_the_months_in_between(
    ada: AsyncClient, book: Book
) -> None:
    await make_budget(ada, book, month="2025-10", repeats=True)

    assert await amounts(ada, "2025-11", "2025-12", "2026-01") == [[], [], [10_000]]


async def test_turning_it_off_stops_new_months_and_keeps_existing_ones(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    await make_budget(ada, book, repeats=True)
    move_to(clock, 2026, 2, 1)
    [february] = await list_month(ada)

    assert (await patch(ada, february, repeats=False))["repeats"] is False

    move_to(clock, 2026, 3, 1)
    await log_in(ada, "ada@example.com")
    assert await amounts(ada, "2026-01", "2026-02", "2026-03") == [[10_000], [10_000], []]


async def test_turning_it_off_in_an_earlier_month_stops_it_too(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    january = await make_budget(ada, book, repeats=True)
    move_to(clock, 2026, 2, 1)
    await list_month(ada)

    await patch(ada, january, repeats=False)

    move_to(clock, 2026, 3, 1)
    await log_in(ada, "ada@example.com")
    assert await amounts(ada, "2026-02", "2026-03") == [[10_000], []]


# --- editing and deleting --------------------------------------------------------------------


async def test_a_new_limit_applies_to_that_month_and_later_ones(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    await make_budget(ada, book, repeats=True)
    move_to(clock, 2026, 3, 1)
    await log_in(ada, "ada@example.com")
    [february] = await list_month(ada, "2026-02")

    await patch(ada, february, amount_minor=15_000)

    move_to(clock, 2026, 4, 1)
    await log_in(ada, "ada@example.com")
    assert await amounts(ada, "2026-01", "2026-02", "2026-03", "2026-04") == [
        [10_000],
        [15_000],
        [15_000],
        [15_000],
    ]


async def test_budgets_from_before_the_repetition_are_separate(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    december = await make_budget(ada, book, month="2025-12", amount_minor=5_000)
    await make_budget(ada, book, repeats=True)

    assert (await patch(ada, december, amount_minor=6_000))["repeats"] is False
    await ada.delete(f"{BUDGETS}/{december['id']}")

    move_to(clock, 2026, 2, 1)
    assert await amounts(ada, "2026-01", "2026-02") == [[10_000], [10_000]]


async def test_a_deleted_budget_does_not_come_back(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    await make_budget(ada, book, repeats=True)
    move_to(clock, 2026, 2, 1)
    [february] = await list_month(ada)

    response = await ada.delete(f"{BUDGETS}/{february['id']}")

    assert response.status_code == HTTPStatus.NO_CONTENT
    move_to(clock, 2026, 3, 1)
    await log_in(ada, "ada@example.com")
    assert await amounts(ada, "2026-01", "2026-02", "2026-03") == [[10_000], [], []]


# --- isolation -------------------------------------------------------------------------------


async def test_changes_do_not_touch_another_users_repeating_budget(
    ada: AsyncClient, bob: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    adas = await make_budget(ada, book, repeats=True)
    bobs_food = await category_id(bob, "Food", "expense")
    await make_budget(bob, book, category_id=bobs_food, repeats=True, amount_minor=3_000)

    forbidden = await bob.patch(f"{BUDGETS}/{adas['id']}", json={"repeats": False})
    await patch(ada, adas, amount_minor=20_000)

    assert forbidden.status_code == HTTPStatus.NOT_FOUND
    move_to(clock, 2026, 2, 1)
    assert [budget["amount_minor"] for budget in await list_month(ada)] == [20_000]
    assert [budget["amount_minor"] for budget in await list_month(bob)] == [3_000]
