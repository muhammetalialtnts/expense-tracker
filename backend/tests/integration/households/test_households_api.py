"""Creating, listing, renaming and leaving households."""

import uuid
from http import HTTPStatus

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Household, HouseholdMember
from tests.integration.households.conftest import (
    HOUSEHOLDS,
    Home,
    Trio,
    create_household,
    equal_split,
    get_json,
    join,
    new_expense,
    put_split,
)
from tests.support.users import PASSWORD


async def test_create_household_makes_the_creator_its_first_member(ada: AsyncClient) -> None:
    response = await ada.post(HOUSEHOLDS, json={"name": "  Flat 4  "})

    assert response.status_code == HTTPStatus.CREATED
    body = response.json()
    assert body["name"] == "Flat 4"
    assert body["member_count"] == 1
    detail = await get_json(ada, f"{HOUSEHOLDS}/{body['id']}")
    assert detail["members"] == [
        {
            "id": body["my_member_id"],
            "display_name": "Ada",
            "is_active": True,
            "is_me": True,
            "joined_at": detail["members"][0]["joined_at"],
            "left_at": None,
        }
    ]


@pytest.mark.parametrize("body", [{"name": "   "}, {"name": "x" * 101}, {}, {"name": "A", "x": 1}])
async def test_create_household_validates_the_body(
    ada: AsyncClient, body: dict[str, object]
) -> None:
    response = await ada.post(HOUSEHOLDS, json=body)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_a_user_can_be_in_at_most_twenty_households(ada: AsyncClient) -> None:
    for number in range(20):
        await create_household(ada, f"House {number}")

    response = await ada.post(HOUSEHOLDS, json={"name": "One too many"})

    assert response.status_code == HTTPStatus.CONFLICT
    assert response.json()["error"]["code"] == "TOO_MANY_HOUSEHOLDS"


async def test_list_shows_only_my_households_with_pages(
    home: Home, ada: AsyncClient, bob: AsyncClient, cem: AsyncClient
) -> None:
    await create_household(ada, "Zebra")

    mine = await get_json(ada, HOUSEHOLDS)
    paged = await get_json(ada, f"{HOUSEHOLDS}?page=2&page_size=1")

    assert [item["name"] for item in mine["data"]] == ["Home", "Zebra"]
    assert mine["meta"] == {"page": 1, "page_size": 50, "total": 2}
    assert mine["data"][0]["member_count"] == 2
    assert mine["data"][0]["my_member_id"] == home.ada
    assert [item["name"] for item in paged["data"]] == ["Zebra"]
    assert (await get_json(bob, HOUSEHOLDS))["meta"]["total"] == 1
    assert (await get_json(cem, HOUSEHOLDS))["data"] == []


async def test_any_active_member_can_rename(home: Home, ada: AsyncClient, bob: AsyncClient) -> None:
    response = await bob.patch(f"{HOUSEHOLDS}/{home.id}", json={"name": "Our flat"})

    assert response.status_code == HTTPStatus.OK
    assert response.json()["name"] == "Our flat"
    assert response.json()["my_member_id"] == home.bob
    assert (await get_json(ada, f"{HOUSEHOLDS}/{home.id}"))["name"] == "Our flat"


async def test_rename_validates_the_name(home: Home, ada: AsyncClient) -> None:
    response = await ada.patch(f"{HOUSEHOLDS}/{home.id}", json={"name": ""})

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_leaving_removes_access_at_once_but_keeps_the_name_in_the_list(
    home: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    response = await bob.post(f"{HOUSEHOLDS}/{home.id}/leave")

    assert response.status_code == HTTPStatus.NO_CONTENT
    assert (await bob.get(f"{HOUSEHOLDS}/{home.id}")).status_code == HTTPStatus.NOT_FOUND
    assert (await get_json(bob, HOUSEHOLDS))["data"] == []
    detail = await get_json(ada, f"{HOUSEHOLDS}/{home.id}")
    assert detail["member_count"] == 1
    former = next(member for member in detail["members"] if member["id"] == home.bob)
    assert former["is_active"] is False
    assert former["display_name"] == "Bob"
    assert former["left_at"] is not None


async def test_a_new_profile_name_shows_in_the_household(
    home: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    renamed = await bob.patch("/api/v1/me", json={"name": "Robert"})

    assert renamed.status_code == HTTPStatus.OK, renamed.text
    members = (await get_json(ada, f"{HOUSEHOLDS}/{home.id}"))["members"]
    assert {member["display_name"] for member in members} == {"Ada", "Robert"}


async def test_leaving_needs_a_zero_balance(home: Home, ada: AsyncClient, bob: AsyncClient) -> None:
    await put_split(ada, await new_expense(ada), equal_split(home.id, [home.ada, home.bob]))

    refused = await bob.post(f"{HOUSEHOLDS}/{home.id}/leave")
    owed = await ada.post(f"{HOUSEHOLDS}/{home.id}/leave")

    assert refused.status_code == HTTPStatus.CONFLICT
    assert refused.json()["error"]["code"] == "BALANCE_NOT_ZERO"
    assert owed.status_code == HTTPStatus.CONFLICT
    assert (await bob.get(f"{HOUSEHOLDS}/{home.id}")).status_code == HTTPStatus.OK


async def test_leaving_after_settling_up_works_and_returning_reuses_the_member(
    home: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    await put_split(ada, await new_expense(ada, 9000), equal_split(home.id, [home.ada, home.bob]))
    settlement = {
        "from_member_id": home.bob,
        "to_member_id": home.ada,
        "amount_minor": 4500,
        "currency": "USD",
    }
    assert (await bob.post(f"{HOUSEHOLDS}/{home.id}/settlements", json=settlement)).status_code == (
        HTTPStatus.CREATED
    )

    assert (await bob.post(f"{HOUSEHOLDS}/{home.id}/leave")).status_code == HTTPStatus.NO_CONTENT
    came_back = await join(ada, bob, home.id)

    assert came_back["my_member_id"] == home.bob
    assert came_back["member_count"] == 2


async def test_the_last_member_leaving_deletes_the_household(
    ada: AsyncClient, db_session: AsyncSession
) -> None:
    created = await create_household(ada)
    household_id = uuid.UUID(created["id"])

    response = await ada.post(f"{HOUSEHOLDS}/{created['id']}/leave")

    assert response.status_code == HTTPStatus.NO_CONTENT
    assert await db_session.scalar(select(func.count()).select_from(Household)) == 0
    assert (
        await db_session.scalar(
            select(func.count())
            .select_from(HouseholdMember)
            .where(HouseholdMember.household_id == household_id)
        )
        == 0
    )


async def test_deleting_an_account_keeps_the_member_and_the_balances(
    trio: Trio, ada: AsyncClient, bob: AsyncClient, cem: AsyncClient, db_session: AsyncSession
) -> None:
    bobs_tx = await new_expense(bob, 3000)
    await put_split(bob, bobs_tx, equal_split(trio.id, [trio.ada, trio.bob, trio.cem]))
    await put_split(
        ada, await new_expense(ada, 600), equal_split(trio.id, [trio.ada, trio.bob, trio.cem])
    )

    deleted = await bob.request("DELETE", "/api/v1/me", json={"password": PASSWORD})

    assert deleted.status_code == HTTPStatus.NO_CONTENT
    detail = await get_json(ada, f"{HOUSEHOLDS}/{trio.id}")
    gone = next(member for member in detail["members"] if member["id"] == trio.bob)
    assert gone["display_name"] == "Bob"
    assert gone["is_active"] is False
    member = await db_session.get(HouseholdMember, uuid.UUID(trio.bob))
    assert member is not None
    assert member.user_id is None
    balances = (await get_json(ada, f"{HOUSEHOLDS}/{trio.id}/balances"))["balances"]
    assert sum(row["amount_minor"] for row in balances) == 0
    by_member = {row["member_id"]: row["amount_minor"] for row in balances}
    assert by_member[trio.bob] == 3000 - 1000 - 200
    expenses = (await get_json(ada, f"{HOUSEHOLDS}/{trio.id}/expenses"))["data"]
    assert len(expenses) == 2


async def test_deleting_the_last_members_account_deletes_the_household(
    ada: AsyncClient, db_session: AsyncSession
) -> None:
    await create_household(ada)

    deleted = await ada.request("DELETE", "/api/v1/me", json={"password": PASSWORD})

    assert deleted.status_code == HTTPStatus.NO_CONTENT
    assert await db_session.scalar(select(func.count()).select_from(Household)) == 0
