"""Splitting a transaction with a household, and what the other members get to see of it."""

import json
from http import HTTPStatus

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import SharedExpense
from tests.integration.conftest import Book
from tests.integration.households.conftest import (
    HOUSEHOLDS,
    TRANSACTIONS,
    Home,
    Trio,
    balances,
    create_household,
    equal_split,
    exact_split,
    get_json,
    join,
    new_expense,
    put_split,
)


def _shares(expense: dict[str, object]) -> dict[str, int]:
    shares = expense["shares"]
    assert isinstance(shares, list)
    return {share["member_id"]: share["amount_minor"] for share in shares}


async def test_equal_split_hands_out_leftover_minor_units_in_a_fixed_order(
    trio: Trio, ada: AsyncClient
) -> None:
    transaction_id = await new_expense(ada, 10_000)
    members = [trio.ada, trio.bob, trio.cem]

    expense = await put_split(ada, transaction_id, equal_split(trio.id, members))

    shares = _shares(expense)
    assert sum(shares.values()) == 10_000
    assert sorted(shares.values()) == [3333, 3333, 3334]
    assert shares[min(members)] == 3334  # the smallest member id gets the extra minor unit
    assert expense["payer_member_id"] == trio.ada
    assert expense["split_mode"] == "equal"
    assert expense["amount_minor"] == 10_000
    assert expense["currency"] == "USD"
    assert expense["occurred_on"] == "2026-01-10"
    assert expense["description"] == "Dinner"


async def test_exact_split_keeps_the_shares_given(trio: Trio, ada: AsyncClient) -> None:
    transaction_id = await new_expense(ada, 10_000)

    expense = await put_split(
        ada, transaction_id, exact_split(trio.id, {trio.ada: 0, trio.bob: 7000, trio.cem: 3000})
    )

    assert _shares(expense) == {trio.ada: 0, trio.bob: 7000, trio.cem: 3000}
    assert expense["split_mode"] == "exact"


async def test_the_payer_does_not_have_to_be_part_of_the_split(
    home: Home, ada: AsyncClient
) -> None:
    expense = await put_split(ada, await new_expense(ada, 500), equal_split(home.id, [home.bob]))

    assert _shares(expense) == {home.bob: 500}


@pytest.mark.parametrize(
    ("make_body", "message"),
    [
        (lambda h: exact_split(h.id, {h.ada: 100, h.bob: 100}), "add up"),
        (lambda h: exact_split(h.id, {h.ada: 5000, h.bob: 4001}), "add up"),
        (lambda h: equal_split(h.id, [h.ada, "00000000-0000-4000-8000-000000000001"]), "member"),
    ],
    ids=["short", "over", "stranger"],
)
async def test_a_split_that_cannot_work_is_refused(
    home: Home, ada: AsyncClient, make_body: object, message: str
) -> None:
    transaction_id = await new_expense(ada, 9000)

    response = await ada.put(f"{TRANSACTIONS}/{transaction_id}/split", json=make_body(home))  # type: ignore[operator]

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert response.json()["error"]["code"] == "INVALID_SPLIT"
    assert message in response.json()["error"]["message"]
    assert (await ada.get(f"{TRANSACTIONS}/{transaction_id}/split")).status_code == 404


@pytest.mark.parametrize(
    "patch",
    [
        {"split_mode": "equal"},
        {"split_mode": "equal", "member_ids": []},
        {"split_mode": "equal", "member_ids": ["x"]},
        {"split_mode": "exact", "shares": []},
        {"split_mode": "exact", "member_ids": []},
        {"split_mode": "equal", "member_ids": ["a"], "shares": []},
        {"split_mode": "other"},
        {"description": " "},
        {"extra": 1},
    ],
)
async def test_split_body_is_validated(
    home: Home, ada: AsyncClient, patch: dict[str, object]
) -> None:
    body = {"household_id": home.id, "description": "Dinner", **patch}

    response = await ada.put(f"{TRANSACTIONS}/{await new_expense(ada)}/split", json=body)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_exact_shares_must_not_repeat_a_member_or_go_negative(
    home: Home, ada: AsyncClient
) -> None:
    transaction_id = await new_expense(ada, 100)
    url = f"{TRANSACTIONS}/{transaction_id}/split"
    twice = exact_split(home.id, {home.ada: 50})
    twice["shares"].append({"member_id": home.ada, "amount_minor": 50})
    negative = exact_split(home.id, {home.ada: 150, home.bob: -50})

    assert (await ada.put(url, json=twice)).status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert (await ada.put(url, json=negative)).status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_only_expenses_can_be_split(home: Home, ada: AsyncClient, book: Book) -> None:
    income = await ada.post(
        TRANSACTIONS,
        json={
            "type": "income",
            "account_id": book.bank,
            "category_id": book.salary,
            "amount_minor": 1000,
            "occurred_on": "2026-01-10",
        },
    )
    transfer = await ada.post(
        TRANSACTIONS,
        json={
            "type": "transfer",
            "account_id": book.bank,
            "to_account_id": book.wallet,
            "amount_minor": 1000,
            "occurred_on": "2026-01-10",
        },
    )

    for created in (income, transfer):
        response = await ada.put(
            f"{TRANSACTIONS}/{created.json()['id']}/split",
            json=equal_split(home.id, [home.ada, home.bob]),
        )
        assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
        assert response.json()["error"]["code"] == "INVALID_SPLIT"


async def test_you_cannot_split_someone_elses_transaction(
    home: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    adas = await new_expense(ada)

    for method, body in (
        ("PUT", equal_split(home.id, [home.bob])),
        ("GET", None),
        ("DELETE", None),
    ):
        response = await bob.request(method, f"{TRANSACTIONS}/{adas}/split", json=body)
        assert response.status_code == HTTPStatus.NOT_FOUND
        assert response.json()["error"]["code"] == "TRANSACTION_NOT_FOUND"


async def test_you_cannot_split_into_a_household_you_are_not_in(
    home: Home, bob: AsyncClient, cem: AsyncClient
) -> None:
    response = await cem.put(
        f"{TRANSACTIONS}/{await new_expense(cem)}/split", json=equal_split(home.id, [home.bob])
    )

    assert response.status_code == HTTPStatus.NOT_FOUND
    assert response.json()["error"]["code"] == "HOUSEHOLD_NOT_FOUND"


async def test_a_split_cannot_include_a_member_of_another_household(
    home: Home, ada: AsyncClient, bob: AsyncClient, cem: AsyncClient
) -> None:
    other = await create_household(bob, "Other")
    joined = await join(bob, cem, other["id"])

    response = await ada.put(
        f"{TRANSACTIONS}/{await new_expense(ada)}/split",
        json=equal_split(home.id, [home.ada, joined["my_member_id"]]),
    )

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_saving_again_replaces_the_split(
    trio: Trio, ada: AsyncClient, db_session: AsyncSession
) -> None:
    transaction_id = await new_expense(ada, 9000)
    first = await put_split(
        ada, transaction_id, equal_split(trio.id, [trio.ada, trio.bob, trio.cem])
    )

    second = await put_split(
        ada, transaction_id, exact_split(trio.id, {trio.bob: 9000}, "Bob's share only")
    )

    assert second["id"] == first["id"]
    assert _shares(second) == {trio.bob: 9000}
    assert second["description"] == "Bob's share only"
    assert await db_session.scalar(select(func.count()).select_from(SharedExpense)) == 1
    assert _shares(await get_json(ada, f"{TRANSACTIONS}/{transaction_id}/split")) == {
        trio.bob: 9000
    }


async def test_a_transaction_has_one_split_in_one_household(
    home: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    other = await create_household(ada, "Other")
    transaction_id = await new_expense(ada)
    await put_split(ada, transaction_id, equal_split(home.id, [home.ada, home.bob]))

    response = await ada.put(
        f"{TRANSACTIONS}/{transaction_id}/split",
        json=equal_split(other["id"], [other["my_member_id"]]),
    )

    assert response.status_code == HTTPStatus.CONFLICT
    assert response.json()["error"]["code"] == "SPLIT_IN_OTHER_HOUSEHOLD"


async def test_removing_a_split_returns_the_balances_to_zero(
    home: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    transaction_id = await new_expense(ada, 4000)
    await put_split(ada, transaction_id, equal_split(home.id, [home.ada, home.bob]))

    removed = await ada.delete(f"{TRANSACTIONS}/{transaction_id}/split")

    assert removed.status_code == HTTPStatus.NO_CONTENT
    assert (await ada.delete(f"{TRANSACTIONS}/{transaction_id}/split")).status_code == 404
    assert (await ada.get(f"{TRANSACTIONS}/{transaction_id}/split")).json()["error"]["code"] == (
        "SPLIT_NOT_FOUND"
    )
    assert (await get_json(bob, f"{HOUSEHOLDS}/{home.id}/expenses"))["data"] == []
    assert (await get_json(bob, f"{HOUSEHOLDS}/{home.id}/balances"))["balances"] == []


async def test_members_see_only_what_was_shared(
    home: Home, ada: AsyncClient, bob: AsyncClient, book: Book
) -> None:
    body = {
        "type": "expense",
        "account_id": book.bank,
        "category_id": book.rent,
        "amount_minor": 12_000,
        "occurred_on": "2026-01-09",
        "payee": "Landlord Ltd",
        "note": "keep this private",
    }
    created = (await ada.post(TRANSACTIONS, json=body)).json()
    await put_split(ada, created["id"], equal_split(home.id, [home.ada, home.bob], "January rent"))

    listed = await get_json(bob, f"{HOUSEHOLDS}/{home.id}/expenses")
    single = await get_json(bob, f"{HOUSEHOLDS}/{home.id}/expenses/{listed['data'][0]['id']}")

    expected_keys = {
        "id", "household_id", "description", "amount_minor", "currency", "occurred_on",
        "payer_member_id", "split_mode", "shares", "created_at", "updated_at",
    }  # fmt: skip
    for expense in (listed["data"][0], single):
        assert set(expense) == expected_keys
        assert expense["description"] == "January rent"
        assert expense["payer_member_id"] == home.ada
    everything = json.dumps([listed, single])
    secrets = ["Landlord", "private", book.bank, book.rent, created["id"], "payee", "note", "tags"]
    for secret in [*secrets, "account"]:
        assert secret not in everything
    assert listed["meta"] == {"page": 1, "page_size": 50, "total": 1}


async def test_expenses_are_listed_newest_first_with_pages(
    home: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    for day in ("2026-01-03", "2026-01-05", "2026-01-04"):
        transaction_id = await new_expense(ada, 100, occurred_on=day)
        await put_split(ada, transaction_id, equal_split(home.id, [home.ada, home.bob], day))

    first = await get_json(bob, f"{HOUSEHOLDS}/{home.id}/expenses?page_size=2")
    second = await get_json(bob, f"{HOUSEHOLDS}/{home.id}/expenses?page_size=2&page=2")

    assert [item["occurred_on"] for item in first["data"]] == ["2026-01-05", "2026-01-04"]
    assert [item["occurred_on"] for item in second["data"]] == ["2026-01-03"]
    assert first["meta"]["total"] == 3


async def test_a_member_who_left_freezes_their_expenses(
    home: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    transaction_id = await new_expense(bob, 6000)
    await put_split(bob, transaction_id, equal_split(home.id, [home.ada, home.bob]))
    await ada.post(
        f"{HOUSEHOLDS}/{home.id}/settlements",
        json={
            "from_member_id": home.ada,
            "to_member_id": home.bob,
            "amount_minor": 3000,
            "currency": "USD",
        },
    )
    assert (await bob.post(f"{HOUSEHOLDS}/{home.id}/leave")).status_code == HTTPStatus.NO_CONTENT

    # Bob's own transaction is now free: editing or deleting it no longer touches the household.
    changed = await bob.patch(f"{TRANSACTIONS}/{transaction_id}", json={"amount_minor": 1})
    deleted = await bob.delete(f"{TRANSACTIONS}/{transaction_id}")

    assert changed.status_code == HTTPStatus.OK
    assert deleted.status_code == HTTPStatus.NO_CONTENT
    expenses = (await get_json(ada, f"{HOUSEHOLDS}/{home.id}/expenses"))["data"]
    assert [item["amount_minor"] for item in expenses] == [6000]
    assert (await bob.get(f"{TRANSACTIONS}/{transaction_id}/split")).status_code == 404


async def test_someone_who_left_stays_in_an_old_split_but_cannot_be_added_to_a_new_one(
    home: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    old_id = await new_expense(ada, 6000)
    await put_split(ada, old_id, equal_split(home.id, [home.ada, home.bob]))
    settled = {"from_member_id": home.bob, "to_member_id": home.ada, "currency": "USD"}
    await bob.post(f"{HOUSEHOLDS}/{home.id}/settlements", json={**settled, "amount_minor": 3000})
    assert (await bob.post(f"{HOUSEHOLDS}/{home.id}/leave")).status_code == HTTPStatus.NO_CONTENT

    renamed = await put_split(
        ada, old_id, equal_split(home.id, [home.ada, home.bob], "Birthday dinner")
    )
    new_id = await new_expense(ada, 4000)
    refused = await ada.put(
        f"{TRANSACTIONS}/{new_id}/split", json=equal_split(home.id, [home.ada, home.bob])
    )

    assert renamed["description"] == "Birthday dinner"
    assert {share["member_id"] for share in renamed["shares"]} == {home.ada, home.bob}
    assert set((await balances(ada, home.id)).values()) == {0}
    assert refused.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_split_endpoints_need_a_signed_in_user(
    home: Home, ada: AsyncClient, client: AsyncClient
) -> None:
    transaction_id = await new_expense(ada)
    client.cookies.clear()

    for method in ("GET", "PUT", "DELETE"):
        response = await client.request(method, f"{TRANSACTIONS}/{transaction_id}/split", json={})
        assert response.status_code == HTTPStatus.UNAUTHORIZED
