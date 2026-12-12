"""Balances, payment suggestions and settlements."""

import random
from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient

from tests.integration.households.conftest import (
    HOUSEHOLDS,
    Home,
    Trio,
    balances,
    equal_split,
    exact_split,
    get_json,
    new_expense,
    put_split,
)


def _settlement(
    from_member: str, to_member: str, amount: int = 1000, **fields: Any
) -> dict[str, Any]:
    return {
        "from_member_id": from_member,
        "to_member_id": to_member,
        "amount_minor": amount,
        "currency": "USD",
        **fields,
    }


async def test_balances_are_paid_minus_own_shares(
    trio: Trio, ada: AsyncClient, bob: AsyncClient, cem: AsyncClient
) -> None:
    everyone = [trio.ada, trio.bob, trio.cem]
    await put_split(ada, await new_expense(ada, 9000), equal_split(trio.id, everyone))
    await put_split(bob, await new_expense(bob, 3000), equal_split(trio.id, [trio.bob, trio.cem]))

    result = await balances(cem, trio.id)

    assert result == {
        (trio.ada, "USD"): 9000 - 3000,
        (trio.bob, "USD"): 3000 - 3000 - 1500 + 0,
        (trio.cem, "USD"): -3000 - 1500,
    }


async def test_balances_never_mix_currencies(
    home: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    await put_split(ada, await new_expense(ada, 1000), equal_split(home.id, [home.ada, home.bob]))
    await put_split(
        bob,
        await new_expense(bob, 200_000, currency="JPY"),
        equal_split(home.id, [home.ada, home.bob]),
    )

    data = await get_json(ada, f"{HOUSEHOLDS}/{home.id}/balances")

    assert await balances(ada, home.id) == {
        (home.ada, "USD"): 500,
        (home.bob, "USD"): -500,
        (home.ada, "JPY"): -100_000,
        (home.bob, "JPY"): 100_000,
    }
    assert sorted(
        (item["currency"], item["from_member_id"], item["to_member_id"], item["amount_minor"])
        for item in data["suggestions"]
    ) == [
        ("JPY", home.ada, home.bob, 100_000),
        ("USD", home.bob, home.ada, 500),
    ]


async def test_suggestions_are_a_short_list_that_settles_everything(
    trio: Trio, ada: AsyncClient
) -> None:
    await put_split(
        ada, await new_expense(ada, 9000), equal_split(trio.id, [trio.ada, trio.bob, trio.cem])
    )

    data = await get_json(ada, f"{HOUSEHOLDS}/{trio.id}/balances")

    suggestions = data["suggestions"]
    assert len(suggestions) == 2
    assert {item["to_member_id"] for item in suggestions} == {trio.ada}
    assert [item["amount_minor"] for item in suggestions] == [3000, 3000]


async def test_a_new_household_has_no_balances(home: Home, ada: AsyncClient) -> None:
    data = await get_json(ada, f"{HOUSEHOLDS}/{home.id}/balances")

    assert data == {"balances": [], "suggestions": []}


async def test_recording_a_settlement_moves_the_balances_and_nothing_else(
    home: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    await put_split(ada, await new_expense(ada, 9000), equal_split(home.id, [home.ada, home.bob]))
    accounts_before = (await get_json(bob, "/api/v1/accounts"))["data"]

    response = await bob.post(
        f"{HOUSEHOLDS}/{home.id}/settlements", json=_settlement(home.bob, home.ada, 1500)
    )

    assert response.status_code == HTTPStatus.CREATED
    body = response.json()
    assert body["occurred_on"] == "2026-01-15"
    assert body["recorded_by_member_id"] == home.bob
    assert body["household_id"] == home.id
    assert await balances(ada, home.id) == {(home.ada, "USD"): 3000, (home.bob, "USD"): -3000}
    assert (await get_json(bob, "/api/v1/accounts"))["data"] == accounts_before
    assert (await get_json(bob, "/api/v1/transactions"))["meta"]["total"] == 0


async def test_either_person_involved_can_record_but_nobody_else(
    trio: Trio, ada: AsyncClient, bob: AsyncClient, cem: AsyncClient
) -> None:
    url = f"{HOUSEHOLDS}/{trio.id}/settlements"

    by_receiver = await ada.post(url, json=_settlement(trio.bob, trio.ada))
    by_sender = await bob.post(url, json=_settlement(trio.bob, trio.ada))
    by_bystander = await cem.post(url, json=_settlement(trio.bob, trio.ada))

    assert by_receiver.status_code == HTTPStatus.CREATED
    assert by_sender.status_code == HTTPStatus.CREATED
    assert by_bystander.status_code == HTTPStatus.FORBIDDEN
    assert by_bystander.json()["error"]["code"] == "SETTLEMENT_FORBIDDEN"
    assert by_receiver.json()["recorded_by_member_id"] == trio.ada


async def test_a_settlement_can_carry_a_date(home: Home, ada: AsyncClient) -> None:
    response = await ada.post(
        f"{HOUSEHOLDS}/{home.id}/settlements",
        json=_settlement(home.ada, home.bob, occurred_on="2025-12-31"),
    )

    assert response.json()["occurred_on"] == "2025-12-31"


@pytest.mark.parametrize(
    "patch",
    [
        {"amount_minor": 0},
        {"amount_minor": -5},
        {"amount_minor": 1.5},
        {"currency": "XXX"},
        {"occurred_on": "not-a-date"},
        {"extra": 1},
        {"to_member_id": "same"},
    ],
)
async def test_settlement_body_is_validated(
    home: Home, ada: AsyncClient, patch: dict[str, Any]
) -> None:
    body = _settlement(home.ada, home.bob) | patch
    if patch.get("to_member_id") == "same":
        body["to_member_id"] = home.ada

    response = await ada.post(f"{HOUSEHOLDS}/{home.id}/settlements", json=body)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_a_settlement_with_someone_outside_the_household_is_refused(
    home: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    other = (await bob.post(HOUSEHOLDS, json={"name": "Other"})).json()

    response = await ada.post(
        f"{HOUSEHOLDS}/{home.id}/settlements", json=_settlement(home.ada, other["my_member_id"])
    )

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "INVALID_SETTLEMENT"


async def test_only_the_recorder_can_delete_a_settlement(
    home: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    created = (
        await ada.post(f"{HOUSEHOLDS}/{home.id}/settlements", json=_settlement(home.bob, home.ada))
    ).json()
    url = f"{HOUSEHOLDS}/{home.id}/settlements/{created['id']}"

    by_other = await bob.delete(url)
    by_recorder = await ada.delete(url)
    again = await ada.delete(url)

    assert by_other.status_code == HTTPStatus.FORBIDDEN
    assert by_recorder.status_code == HTTPStatus.NO_CONTENT
    assert again.status_code == HTTPStatus.NOT_FOUND
    assert await balances(ada, home.id) == {}


async def test_settlements_are_listed_newest_first_with_pages(home: Home, ada: AsyncClient) -> None:
    for day in ("2026-01-02", "2026-01-04", "2026-01-03"):
        await ada.post(
            f"{HOUSEHOLDS}/{home.id}/settlements",
            json=_settlement(home.ada, home.bob, occurred_on=day),
        )

    first = await get_json(ada, f"{HOUSEHOLDS}/{home.id}/settlements?page_size=2")
    second = await get_json(ada, f"{HOUSEHOLDS}/{home.id}/settlements?page_size=2&page=2")

    assert [item["occurred_on"] for item in first["data"]] == ["2026-01-04", "2026-01-03"]
    assert [item["occurred_on"] for item in second["data"]] == ["2026-01-02"]
    assert first["meta"]["total"] == 3


async def test_a_leaver_cannot_be_given_more_than_they_owe_or_be_paid_by_others_again(
    trio: Trio, ada: AsyncClient, bob: AsyncClient, cem: AsyncClient
) -> None:
    from tests.support.users import PASSWORD

    await put_split(
        bob, await new_expense(bob, 9000), equal_split(trio.id, [trio.ada, trio.bob, trio.cem])
    )
    await bob.request("DELETE", "/api/v1/me", json={"password": PASSWORD})
    url = f"{HOUSEHOLDS}/{trio.id}/settlements"
    # Bob (gone) is owed 6000: Ada and Cem owe him 3000 each.

    too_much = await ada.post(url, json=_settlement(trio.ada, trio.bob, 6001))
    wrong_way = await ada.post(url, json=_settlement(trio.bob, trio.ada, 100))
    fine = await ada.post(url, json=_settlement(trio.ada, trio.bob, 3000))
    cem_fine = await cem.post(url, json=_settlement(trio.cem, trio.bob, 3000))

    assert too_much.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert wrong_way.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert fine.status_code == HTTPStatus.CREATED
    assert cem_fine.status_code == HTTPStatus.CREATED
    assert await balances(ada, trio.id) == {
        (trio.ada, "USD"): 0,
        (trio.bob, "USD"): 0,
        (trio.cem, "USD"): 0,
    }
    # Settlements that involve someone who has left are locked.
    locked = await ada.delete(f"{url}/{fine.json()['id']}")
    assert locked.status_code == HTTPStatus.CONFLICT
    assert locked.json()["error"]["code"] == "SETTLEMENT_LOCKED"
    assert (await cem.post(f"{HOUSEHOLDS}/{trio.id}/leave")).status_code == HTTPStatus.NO_CONTENT


async def test_balances_add_up_to_zero_for_many_random_expenses_and_settlements(
    trio: Trio, ada: AsyncClient, bob: AsyncClient, cem: AsyncClient
) -> None:
    rng = random.Random(7)
    clients = {trio.ada: ada, trio.bob: bob, trio.cem: cem}
    members = list(clients)
    for _ in range(12):
        payer = rng.choice(members)
        amount = rng.randint(1, 50_000)
        transaction_id = await new_expense(clients[payer], amount)
        chosen = rng.sample(members, rng.randint(1, 3))
        if rng.random() < 0.5:
            body = equal_split(trio.id, chosen)
        else:
            first, *rest = chosen
            cut = rng.randint(0, amount)
            shares = {first: cut} if not rest else {first: cut, rest[0]: amount - cut}
            shares = shares if rest else {first: amount}
            body = exact_split(trio.id, shares)
        await put_split(clients[payer], transaction_id, body)
        sender, receiver = rng.sample(members, 2)
        await clients[sender].post(
            f"{HOUSEHOLDS}/{trio.id}/settlements",
            json=_settlement(sender, receiver, rng.randint(1, 5000)),
        )
        await balances(ada, trio.id)  # asserts a zero total per currency every time


@pytest.mark.parametrize(("method", "suffix"), [("GET", "balances"), ("GET", "settlements")])
async def test_unauthenticated_requests_are_rejected(
    home: Home, client: AsyncClient, method: str, suffix: str
) -> None:
    client.cookies.clear()

    response = await client.request(method, f"{HOUSEHOLDS}/{home.id}/{suffix}")

    assert response.status_code == HTTPStatus.UNAUTHORIZED
