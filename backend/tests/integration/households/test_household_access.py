"""Who can reach what. Non-members, former members and members of other households get 404
for every household endpoint, and ids from one household never work inside another."""

from dataclasses import dataclass
from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient

from tests.integration.households.conftest import (
    HOUSEHOLDS,
    create_household,
    equal_split,
    join,
    new_expense,
    put_split,
    settle,
)


@dataclass(frozen=True)
class World:
    """Household A: Ada and Bob. Household B: Bob and Cem. Dan is in no household.

    Every household has an expense, a settlement and an open invite."""

    a: "Place"
    b: "Place"


@dataclass(frozen=True)
class Place:
    household_id: str
    expense_id: str
    settlement_id: str
    invite_id: str
    members: tuple[str, str]


async def _furnish(owner: AsyncClient, other: AsyncClient, name: str) -> Place:
    created = await create_household(owner, name)
    joined = await join(owner, other, created["id"])
    members = (created["my_member_id"], joined["my_member_id"])
    expense = await put_split(
        owner, await new_expense(owner, 3000), equal_split(created["id"], list(members))
    )
    settlement = await settle(
        owner,
        created["id"],
        {
            "from_member_id": members[1],
            "to_member_id": members[0],
            "amount_minor": 100,
            "currency": "USD",
        },
    )
    invite = await owner.post(f"{HOUSEHOLDS}/{created['id']}/invites")
    return Place(
        household_id=created["id"],
        expense_id=expense["id"],
        settlement_id=settlement.json()["id"],
        invite_id=invite.json()["id"],
        members=members,
    )


@pytest.fixture
async def world(ada: AsyncClient, bob: AsyncClient, cem: AsyncClient, dan: AsyncClient) -> World:
    a = await _furnish(ada, bob, "A")
    b = await _furnish(bob, cem, "B")
    return World(a=a, b=b)


UNKNOWN_ID = "00000000-0000-4000-8000-000000000000"

Request = tuple[str, str, dict[str, Any] | None]


def _household_requests(place: Place) -> list[Request]:
    base = f"{HOUSEHOLDS}/{place.household_id}"
    settlement: dict[str, Any] = {
        "from_member_id": place.members[0],
        "to_member_id": place.members[1],
        "amount_minor": 1,
        "currency": "USD",
        "account_id": UNKNOWN_ID,
    }
    return [
        ("GET", base, None),
        ("PATCH", base, {"name": "Hacked"}),
        ("POST", f"{base}/leave", None),
        ("GET", f"{base}/invites", None),
        ("POST", f"{base}/invites", None),
        ("GET", f"{base}/expenses", None),
        ("GET", f"{base}/balances", None),
        ("GET", f"{base}/settlements", None),
        ("POST", f"{base}/settlements", settlement),
    ]


def _item_requests(household: Place, items: Place) -> list[Request]:
    """Item routes of `household` addressed with the ids of `items`."""
    base = f"{HOUSEHOLDS}/{household.household_id}"
    return [
        ("GET", f"{base}/expenses/{items.expense_id}", None),
        ("DELETE", f"{base}/settlements/{items.settlement_id}", None),
        (
            "POST",
            f"{base}/settlements/{items.settlement_id}/account",
            {"account_id": UNKNOWN_ID},
        ),
        ("DELETE", f"{base}/invites/{items.invite_id}", None),
    ]


@pytest.mark.parametrize("who", ["cem", "dan"])
async def test_non_members_get_404_for_everything(
    world: World, request: pytest.FixtureRequest, who: str
) -> None:
    client: AsyncClient = request.getfixturevalue(who)
    place = world.a
    for method, url, body in [
        *_household_requests(place),
        *_item_requests(place, place),
    ]:
        response = await client.request(method, url, json=body)
        assert response.status_code == HTTPStatus.NOT_FOUND, (method, url, response.text)
        assert response.json()["error"]["code"] == "HOUSEHOLD_NOT_FOUND", (method, url)


async def test_a_member_of_household_b_cannot_reach_household_a(
    world: World, cem: AsyncClient
) -> None:
    for method, url, body in _household_requests(world.a):
        response = await cem.request(method, url, json=body)
        assert response.status_code == HTTPStatus.NOT_FOUND, (method, url)


async def test_ids_from_another_household_are_not_found_inside_mine(
    world: World, bob: AsyncClient
) -> None:
    """Bob is in both households, so only the mixed-up ids are wrong."""
    for household, items in ((world.a, world.b), (world.b, world.a)):
        for method, url, body in _item_requests(household, items):
            response = await bob.request(method, url, json=body)
            assert response.status_code == HTTPStatus.NOT_FOUND, (method, url, response.text)


async def test_ids_from_another_household_are_not_found_for_a_single_household_member(
    world: World, ada: AsyncClient, cem: AsyncClient
) -> None:
    for client, household, items in ((ada, world.a, world.b), (cem, world.b, world.a)):
        for method, url, body in _item_requests(household, items):
            response = await client.request(method, url, json=body)
            assert response.status_code == HTTPStatus.NOT_FOUND, (method, url, response.text)


async def test_own_ids_work_for_members(world: World, bob: AsyncClient) -> None:
    for place in (world.a, world.b):
        base = f"{HOUSEHOLDS}/{place.household_id}"
        assert (await bob.get(f"{base}/expenses/{place.expense_id}")).status_code == 200
        assert (await bob.get(base)).status_code == 200


async def test_a_former_member_loses_access_at_once(world: World, cem: AsyncClient) -> None:
    left = await cem.post(f"{HOUSEHOLDS}/{world.b.household_id}/leave")
    assert left.status_code == HTTPStatus.CONFLICT  # Cem owes Bob his share
    await settle(
        cem,
        world.b.household_id,
        {
            "from_member_id": world.b.members[1],
            "to_member_id": world.b.members[0],
            "amount_minor": 1400,
            "currency": "USD",
        },
    )
    assert (await cem.post(f"{HOUSEHOLDS}/{world.b.household_id}/leave")).status_code == 204

    for method, url, body in [
        *_household_requests(world.b),
        *_item_requests(world.b, world.b),
    ]:
        response = await cem.request(method, url, json=body)
        assert response.status_code == HTTPStatus.NOT_FOUND, (method, url)


async def test_unknown_household_ids_are_the_same_404(ada: AsyncClient) -> None:
    responses = {
        (await ada.get(f"{HOUSEHOLDS}/00000000-0000-4000-8000-000000000000")).text,
        (await ada.get(f"{HOUSEHOLDS}/00000000-0000-4000-8000-000000000000/balances")).text,
    }

    assert len(responses) == 1


async def test_split_endpoints_and_transactions_stay_private_to_their_owner(
    world: World, bob: AsyncClient, ada: AsyncClient
) -> None:
    """A member sees the shared expense but can't reach the payer's transaction by any route."""
    listed = (await bob.get(f"{HOUSEHOLDS}/{world.a.household_id}/expenses")).json()["data"]
    assert listed
    transactions = (await bob.get("/api/v1/transactions")).json()
    assert all(item["id"] != listed[0]["id"] for item in transactions["data"])
    for url in (
        f"/api/v1/transactions/{listed[0]['id']}",
        f"/api/v1/transactions/{listed[0]['id']}/split",
    ):
        assert (await bob.get(url)).status_code == HTTPStatus.NOT_FOUND
