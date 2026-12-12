import uuid
from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Category
from app.modules.categories.defaults import DEFAULT_CATEGORIES
from tests.support.users import PASSWORD

CATEGORIES = "/api/v1/categories"
COFFEE = {"name": "Coffee", "kind": "expense", "color": "#7c2d12", "icon": "coffee"}


async def _create(client: AsyncClient, **fields: Any) -> dict[str, Any]:
    response = await client.post(CATEGORIES, json={**COFFEE, **fields})
    assert response.status_code == HTTPStatus.CREATED, response.text
    body: dict[str, Any] = response.json()
    return body


async def _all(client: AsyncClient, **params: str) -> list[dict[str, Any]]:
    response = await client.get(CATEGORIES, params={"page_size": "100", **params})
    assert response.status_code == HTTPStatus.OK
    data: list[dict[str, Any]] = response.json()["data"]
    return data


async def _find(client: AsyncClient, name: str, kind: str = "expense") -> dict[str, Any]:
    return next(c for c in await _all(client) if c["name"] == name and c["kind"] == kind)


async def _count_categories(db_session: AsyncSession) -> int:
    return (await db_session.execute(select(func.count()).select_from(Category))).scalar_one()


# --- defaults ------------------------------------------------------------------------------------


async def test_defaults_exist_after_register(ada: AsyncClient) -> None:
    categories = await _all(ada)

    assert {(c["name"], c["kind"]) for c in categories} == {
        (d.name.en, d.kind.value) for d in DEFAULT_CATEGORIES
    }
    assert {"Food", "Transport", "Rent", "Utilities", "Subscriptions"} <= {
        c["name"] for c in categories if c["kind"] == "expense"
    }
    assert {"Salary", "Other"} <= {c["name"] for c in categories if c["kind"] == "income"}
    assert all(c["parent_id"] is None for c in categories)


async def test_each_user_gets_their_own_defaults(ada: AsyncClient, bob: AsyncClient) -> None:
    ada_ids = {c["id"] for c in await _all(ada)}
    bob_ids = {c["id"] for c in await _all(bob)}

    assert len(ada_ids) == len(bob_ids) == len(DEFAULT_CATEGORIES)
    assert not ada_ids & bob_ids


# --- create --------------------------------------------------------------------------------------


async def test_create_top_level_category(ada: AsyncClient) -> None:
    response = await ada.post(
        CATEGORIES,
        json={"name": "  Pets ", "kind": "expense", "color": "#A16207", "icon": "paw-print"},
    )

    assert response.status_code == HTTPStatus.CREATED
    body = response.json()
    assert body["name"] == "Pets"
    assert body["color"] == "#a16207"
    assert body["icon"] == "paw-print"
    assert body["parent_id"] is None
    assert uuid.UUID(body["id"])


async def test_create_subcategory(ada: AsyncClient) -> None:
    food = await _find(ada, "Food")

    coffee = await _create(ada, parent_id=food["id"])

    assert coffee["parent_id"] == food["id"]


@pytest.mark.parametrize(
    "fields",
    [
        {"kind": "transfer"},
        {"color": "red"},
        {"color": "#12345"},
        {"icon": "Coffee Cup"},
        {"icon": "x" * 51},
        {"name": " "},
        {"name": "x" * 51},
        {"parent_id": "not-a-uuid"},
        {"budget": 10},
    ],
    ids=lambda fields: next(iter(fields)),
)
async def test_create_validation_errors(ada: AsyncClient, fields: dict[str, Any]) -> None:
    response = await ada.post(CATEGORIES, json={**COFFEE, **fields})

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


async def test_duplicate_names_are_per_kind_and_level(ada: AsyncClient) -> None:
    food = await _find(ada, "Food")

    duplicate = await ada.post(CATEGORIES, json={**COFFEE, "name": "Food"})
    # Allowed: same name as an income category, and as a subcategory under a parent.
    await _create(ada, name="Food", kind="income", icon="utensils")
    await _create(ada, name="Other", parent_id=food["id"])

    assert duplicate.status_code == HTTPStatus.CONFLICT
    assert duplicate.json()["error"]["code"] == "CATEGORY_NAME_TAKEN"


async def test_subcategory_names_are_unique_under_one_parent(ada: AsyncClient) -> None:
    food = await _find(ada, "Food")
    await _create(ada, parent_id=food["id"])

    response = await ada.post(CATEGORIES, json={**COFFEE, "parent_id": food["id"]})

    assert response.status_code == HTTPStatus.CONFLICT


async def test_parent_must_be_valid(ada: AsyncClient, bob: AsyncClient) -> None:
    food = await _find(ada, "Food")
    salary = await _find(ada, "Salary", "income")
    coffee = await _create(ada, parent_id=food["id"])
    bobs_food = await _find(bob, "Food")

    cases = {
        "deeper than one level": coffee["id"],
        "different kind": salary["id"],
        "another user's": bobs_food["id"],
        "missing": str(uuid.uuid4()),
    }
    for case, parent_id in cases.items():
        response = await ada.post(
            CATEGORIES, json={**COFFEE, "name": "Tea", "parent_id": parent_id}
        )
        assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY, case
        assert response.json()["error"]["code"] == "INVALID_PARENT_CATEGORY", case


# --- read / list ---------------------------------------------------------------------------------


async def test_get_category(ada: AsyncClient) -> None:
    created = await _create(ada)

    response = await ada.get(f"{CATEGORIES}/{created['id']}")

    assert response.status_code == HTTPStatus.OK
    assert response.json() == created


async def test_list_orders_expenses_first_then_by_name_and_filters_by_kind(
    ada: AsyncClient,
) -> None:
    everything = await _all(ada)
    income = await _all(ada, kind="income")

    kinds = [c["kind"] for c in everything]
    assert kinds == sorted(kinds)  # "expense" < "income"
    expense_names = [c["name"] for c in everything if c["kind"] == "expense"]
    assert expense_names == sorted(expense_names, key=str.lower)
    assert [c["name"] for c in income] == ["Other", "Salary"]


async def test_list_pagination(ada: AsyncClient) -> None:
    response = await ada.get(CATEGORIES, params={"page": 2, "page_size": 4})

    body = response.json()
    assert len(body["data"]) == 4
    assert body["meta"] == {"page": 2, "page_size": 4, "total": len(DEFAULT_CATEGORIES)}


async def test_list_rejects_unknown_kind(ada: AsyncClient) -> None:
    response = await ada.get(CATEGORIES, params={"kind": "transfer"})

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


# --- update --------------------------------------------------------------------------------------


async def test_update_changes_only_sent_fields(ada: AsyncClient) -> None:
    created = await _create(ada)

    response = await ada.patch(
        f"{CATEGORIES}/{created['id']}", json={"name": "Coffee & tea", "color": "#000000"}
    )

    assert response.status_code == HTTPStatus.OK
    body = response.json()
    assert body["name"] == "Coffee & tea"
    assert body["color"] == "#000000"
    assert body["icon"] == "coffee"
    assert body["kind"] == "expense"
    assert body["updated_at"] >= created["updated_at"]


async def test_move_into_and_out_of_a_parent(ada: AsyncClient) -> None:
    food = await _find(ada, "Food")
    coffee = await _create(ada)
    url = f"{CATEGORIES}/{coffee['id']}"

    moved_in = await ada.patch(url, json={"parent_id": food["id"]})
    moved_out = await ada.patch(url, json={"parent_id": None})

    assert moved_in.json()["parent_id"] == food["id"]
    assert moved_out.json()["parent_id"] is None


async def test_invalid_moves_are_rejected(ada: AsyncClient) -> None:
    food = await _find(ada, "Food")
    shopping = await _find(ada, "Shopping")
    await _create(ada, parent_id=food["id"])

    own_parent = await ada.patch(f"{CATEGORIES}/{food['id']}", json={"parent_id": food["id"]})
    parent_with_children = await ada.patch(
        f"{CATEGORIES}/{food['id']}", json={"parent_id": shopping["id"]}
    )

    assert own_parent.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert parent_with_children.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert parent_with_children.json()["error"]["code"] == "INVALID_PARENT_CATEGORY"


@pytest.mark.parametrize(
    "fields", [{"kind": "income"}, {"name": None}, {"color": None}, {"icon": "Not valid"}]
)
async def test_update_validation_errors(ada: AsyncClient, fields: dict[str, Any]) -> None:
    created = await _create(ada)

    response = await ada.patch(f"{CATEGORIES}/{created['id']}", json=fields)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_rename_to_existing_name_is_409(ada: AsyncClient) -> None:
    created = await _create(ada)

    response = await ada.patch(f"{CATEGORIES}/{created['id']}", json={"name": "Rent"})

    assert response.status_code == HTTPStatus.CONFLICT
    assert (await ada.get(f"{CATEGORIES}/{created['id']}")).json()["name"] == "Coffee"


# --- delete --------------------------------------------------------------------------------------


async def test_delete_category(ada: AsyncClient) -> None:
    rent = await _find(ada, "Rent")
    url = f"{CATEGORIES}/{rent['id']}"

    assert (await ada.delete(url)).status_code == HTTPStatus.NO_CONTENT
    assert (await ada.get(url)).status_code == HTTPStatus.NOT_FOUND


async def test_parent_with_subcategories_cannot_be_deleted(ada: AsyncClient) -> None:
    food = await _find(ada, "Food")
    coffee = await _create(ada, parent_id=food["id"])

    blocked = await ada.delete(f"{CATEGORIES}/{food['id']}")
    await ada.delete(f"{CATEGORIES}/{coffee['id']}")
    allowed = await ada.delete(f"{CATEGORIES}/{food['id']}")

    assert blocked.status_code == HTTPStatus.CONFLICT
    assert blocked.json()["error"]["code"] == "CATEGORY_HAS_SUBCATEGORIES"
    assert allowed.status_code == HTTPStatus.NO_CONTENT


async def test_deleting_the_user_deletes_categories_including_nested_ones(
    ada: AsyncClient, db_session: AsyncSession
) -> None:
    food = await _find(ada, "Food")
    await _create(ada, parent_id=food["id"])

    response = await ada.request("DELETE", "/api/v1/me", json={"password": PASSWORD})

    assert response.status_code == HTTPStatus.NO_CONTENT
    assert await _count_categories(db_session) == 0


# --- isolation & auth ----------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("method", "body"),
    [("GET", None), ("PATCH", {"name": "Mine now"}), ("DELETE", None)],
)
async def test_another_users_category_is_404(
    ada: AsyncClient, bob: AsyncClient, method: str, body: dict[str, str] | None
) -> None:
    created = await _create(ada)

    response = await bob.request(method, f"{CATEGORIES}/{created['id']}", json=body)

    assert response.status_code == HTTPStatus.NOT_FOUND
    assert response.json()["error"]["code"] == "CATEGORY_NOT_FOUND"
    assert (await ada.get(f"{CATEGORIES}/{created['id']}")).json() == created


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", CATEGORIES),
        ("POST", CATEGORIES),
        ("GET", f"{CATEGORIES}/{uuid.UUID(int=1)}"),
        ("PATCH", f"{CATEGORIES}/{uuid.UUID(int=1)}"),
        ("DELETE", f"{CATEGORIES}/{uuid.UUID(int=1)}"),
    ],
)
async def test_requires_sign_in(client: AsyncClient, method: str, path: str) -> None:
    response = await client.request(method, path, json=COFFEE if method == "POST" else None)

    assert response.status_code == HTTPStatus.UNAUTHORIZED
