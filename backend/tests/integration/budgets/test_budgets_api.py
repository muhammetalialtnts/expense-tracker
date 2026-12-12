"""Create, read, update and delete budgets, validation, and keeping users apart."""

from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient

from tests.integration.budgets.conftest import BUDGETS, make_budget, spend
from tests.integration.conftest import Book, category_id, post_json

# --- create ----------------------------------------------------------------------------------


async def test_create_returns_the_budget_with_nothing_spent(ada: AsyncClient, book: Book) -> None:
    budget = await make_budget(ada, book)

    assert budget | {"id": "-", "created_at": "-", "updated_at": "-"} == {
        "id": "-",
        "category_id": book.food,
        "month": "2026-01",
        "amount_minor": 10_000,
        "currency": "USD",
        "rollover": False,
        "repeats": False,
        "carried_over_minor": 0,
        "spent_minor": 0,
        "remaining_minor": 10_000,
        "percent_used": 0,
        "created_at": "-",
        "updated_at": "-",
    }


async def test_currency_defaults_to_the_users_default_currency(
    ada: AsyncClient, book: Book
) -> None:
    await ada.patch("/api/v1/me", json={"default_currency": "TRY"})

    assert (await make_budget(ada, book))["currency"] == "TRY"


async def test_currency_can_be_chosen(ada: AsyncClient, book: Book) -> None:
    assert (await make_budget(ada, book, currency="eur"))["currency"] == "EUR"


@pytest.mark.parametrize(
    "overrides",
    [
        {"month": "2026-13"},
        {"month": "2026-1"},
        {"month": "2026-01-01"},
        {"month": "0000-01"},
        {"amount_minor": 0},
        {"amount_minor": 10.5},
        {"amount_minor": "100"},
        {"currency": "XXX"},
        {"rollover": "maybe"},
        {"note": "not a field"},
    ],
)
async def test_create_rejects_invalid_bodies(
    ada: AsyncClient, book: Book, overrides: dict[str, Any]
) -> None:
    body = {"category_id": book.food, "month": "2026-01", "amount_minor": 10_000, **overrides}

    response = await ada.post(BUDGETS, json=body)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


async def test_income_categories_cannot_have_budgets(ada: AsyncClient, book: Book) -> None:
    body = {"category_id": book.salary, "month": "2026-01", "amount_minor": 10_000}

    response = await ada.post(BUDGETS, json=body)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "INVALID_BUDGET"


async def test_another_users_category_is_rejected(
    ada: AsyncClient, bob: AsyncClient, book: Book
) -> None:
    bobs_food = await category_id(bob, "Food", "expense")
    body = {"category_id": bobs_food, "month": "2026-01", "amount_minor": 10_000}

    response = await ada.post(BUDGETS, json=body)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "INVALID_BUDGET"


async def test_one_budget_per_category_and_month(ada: AsyncClient, book: Book) -> None:
    await make_budget(ada, book)

    duplicate = await ada.post(
        BUDGETS, json={"category_id": book.food, "month": "2026-01", "amount_minor": 5_000}
    )
    next_month = await ada.post(
        BUDGETS, json={"category_id": book.food, "month": "2026-02", "amount_minor": 5_000}
    )

    assert duplicate.status_code == HTTPStatus.CONFLICT
    assert duplicate.json()["error"]["code"] == "BUDGET_ALREADY_EXISTS"
    assert next_month.status_code == HTTPStatus.CREATED


async def test_another_user_may_budget_the_same_month(
    ada: AsyncClient, bob: AsyncClient, book: Book
) -> None:
    await make_budget(ada, book)
    bobs_food = await category_id(bob, "Food", "expense")

    await post_json(bob, BUDGETS, {"category_id": bobs_food, "month": "2026-01", "amount_minor": 1})


# --- read, update, delete --------------------------------------------------------------------


async def test_get_returns_the_budget(ada: AsyncClient, book: Book) -> None:
    budget = await make_budget(ada, book)

    response = await ada.get(f"{BUDGETS}/{budget['id']}")

    assert response.status_code == HTTPStatus.OK
    assert response.json() == budget


async def test_update_changes_only_the_fields_sent(ada: AsyncClient, book: Book) -> None:
    budget = await make_budget(ada, book)

    response = await ada.patch(f"{BUDGETS}/{budget['id']}", json={"amount_minor": 20_000})
    rollover = await ada.patch(f"{BUDGETS}/{budget['id']}", json={"rollover": True})

    assert response.status_code == HTTPStatus.OK
    assert response.json()["amount_minor"] == 20_000
    assert response.json()["remaining_minor"] == 20_000
    assert response.json()["rollover"] is False
    assert rollover.json()["rollover"] is True
    assert rollover.json()["amount_minor"] == 20_000


@pytest.mark.parametrize(
    "body",
    [
        {"amount_minor": None},
        {"rollover": None},
        {"repeats": None},
        {"amount_minor": -1},
        {"month": "2026-02"},
        {"currency": "EUR"},
        {"category_id": "00000000-0000-0000-0000-000000000000"},
    ],
)
async def test_update_rejects_invalid_or_fixed_fields(
    ada: AsyncClient, book: Book, body: dict[str, Any]
) -> None:
    budget = await make_budget(ada, book)

    response = await ada.patch(f"{BUDGETS}/{budget['id']}", json=body)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_delete_removes_the_budget(ada: AsyncClient, book: Book) -> None:
    budget = await make_budget(ada, book)
    url = f"{BUDGETS}/{budget['id']}"

    assert (await ada.delete(url)).status_code == HTTPStatus.NO_CONTENT
    assert (await ada.get(url)).status_code == HTTPStatus.NOT_FOUND


async def test_unknown_budget_is_404(ada: AsyncClient) -> None:
    response = await ada.get(f"{BUDGETS}/00000000-0000-0000-0000-000000000000")

    assert response.status_code == HTTPStatus.NOT_FOUND
    assert response.json()["error"]["code"] == "BUDGET_NOT_FOUND"


# --- categories ------------------------------------------------------------------------------


async def test_deleting_a_category_deletes_its_budgets(ada: AsyncClient, book: Book) -> None:
    snacks = await post_json(
        ada,
        "/api/v1/categories",
        {"name": "Snacks", "kind": "expense", "color": "#7c2d12", "icon": "cookie"},
    )
    budget = await make_budget(ada, book, category_id=snacks["id"])

    response = await ada.delete(f"/api/v1/categories/{snacks['id']}")

    assert response.status_code == HTTPStatus.NO_CONTENT
    assert (await ada.get(f"{BUDGETS}/{budget['id']}")).status_code == HTTPStatus.NOT_FOUND


async def test_replacing_a_category_does_not_move_its_budgets(ada: AsyncClient, book: Book) -> None:
    """The replacement keeps its own budget; moving one could clash with it for the month."""
    await spend(ada, book.wallet, book.rent, 500, "2026-01-10")
    rent_budget = await make_budget(ada, book, category_id=book.rent)
    food_budget = await make_budget(ada, book)

    response = await ada.delete(
        f"/api/v1/categories/{book.rent}", params={"replacement_id": book.food}
    )

    assert response.status_code == HTTPStatus.NO_CONTENT
    assert (await ada.get(f"{BUDGETS}/{rent_budget['id']}")).status_code == HTTPStatus.NOT_FOUND
    food = (await ada.get(f"{BUDGETS}/{food_budget['id']}")).json()
    assert food["spent_minor"] == 500


# --- isolation & auth ------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("method", "body"),
    [("GET", None), ("PATCH", {"amount_minor": 1}), ("DELETE", None)],
)
async def test_another_users_budget_is_404(
    ada: AsyncClient, bob: AsyncClient, book: Book, method: str, body: dict[str, Any] | None
) -> None:
    budget = await make_budget(ada, book)

    response = await bob.request(method, f"{BUDGETS}/{budget['id']}", json=body)

    assert response.status_code == HTTPStatus.NOT_FOUND
    assert response.json()["error"]["code"] == "BUDGET_NOT_FOUND"
    assert (await ada.get(f"{BUDGETS}/{budget['id']}")).json() == budget


async def test_list_shows_only_the_users_own_budgets(
    ada: AsyncClient, bob: AsyncClient, book: Book
) -> None:
    await make_budget(ada, book)

    response = await bob.get(BUDGETS, params={"month": "2026-01"})

    assert response.json() == {"data": [], "meta": {"page": 1, "page_size": 50, "total": 0}}


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", ""),
        ("POST", ""),
        ("GET", "/00000000-0000-0000-0000-000000000000"),
        ("PATCH", "/00000000-0000-0000-0000-000000000000"),
        ("DELETE", "/00000000-0000-0000-0000-000000000000"),
    ],
)
async def test_requires_authentication(client: AsyncClient, method: str, path: str) -> None:
    response = await client.request(method, f"{BUDGETS}{path}", json={})

    assert response.status_code == HTTPStatus.UNAUTHORIZED
