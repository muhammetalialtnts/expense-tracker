"""Invite links: creating, previewing, accepting, revoking, and every way they stop working."""

from datetime import timedelta
from http import HTTPStatus
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_session_token
from app.models import HouseholdInvite
from app.modules.households.service import INVITE_TOKEN_BYTES, MAX_ACTIVE_MEMBERS
from tests.conftest import make_client
from tests.integration.households.conftest import (
    HOUSEHOLDS,
    INVITES,
    Home,
    create_household,
    get_json,
    join,
)
from tests.support.clock import FrozenClock
from tests.support.users import sign_up


async def _invite(client: AsyncClient, household_id: str) -> dict[str, Any]:
    response = await client.post(f"{HOUSEHOLDS}/{household_id}/invites")
    assert response.status_code == HTTPStatus.CREATED, response.text
    result: dict[str, Any] = response.json()
    return result


async def test_an_invite_shows_its_token_once_and_the_database_keeps_only_a_hash(
    home: Home, ada: AsyncClient, db_session: AsyncSession, clock: FrozenClock
) -> None:
    invite = await _invite(ada, home.id)

    stored = (
        await db_session.scalars(
            select(HouseholdInvite).where(
                HouseholdInvite.token_hash == hash_session_token(invite["token"])
            )
        )
    ).one()
    assert len(invite["token"]) >= INVITE_TOKEN_BYTES
    assert stored.token_hash == hash_session_token(invite["token"])
    assert invite["token"] not in (stored.token_hash, str(stored.id))
    assert invite["expires_at"].startswith("2026-01-22T12:00:00")
    listed = (await get_json(ada, f"{HOUSEHOLDS}/{home.id}/invites"))["data"]
    assert [item["id"] for item in listed] == [invite["id"]]
    assert "token" not in listed[0]
    assert listed[0]["invited_by_member_id"] == home.ada


async def test_two_invites_have_different_tokens(home: Home, ada: AsyncClient) -> None:
    first = await _invite(ada, home.id)
    second = await _invite(ada, home.id)

    assert first["token"] != second["token"]


async def test_preview_shows_only_the_household_name_and_the_inviter(
    home: Home, ada: AsyncClient, cem: AsyncClient
) -> None:
    invite = await _invite(ada, home.id)

    response = await cem.post(f"{INVITES}/preview", json={"token": invite["token"]})

    assert response.status_code == HTTPStatus.OK
    assert response.json() == {"household_name": "Home", "invited_by_name": "Ada"}
    assert (await get_json(cem, HOUSEHOLDS))["data"] == []


async def test_accepting_joins_the_household_with_the_users_name(
    home: Home, ada: AsyncClient, cem: AsyncClient
) -> None:
    joined = await join(ada, cem, home.id)

    assert joined["id"] == home.id
    assert joined["member_count"] == 3
    detail = await get_json(cem, f"{HOUSEHOLDS}/{home.id}")
    assert sorted(member["display_name"] for member in detail["members"]) == ["Ada", "Bob", "Cem"]
    assert [
        member["is_me"] for member in detail["members"] if member["id"] == joined["my_member_id"]
    ] == [True]


async def test_an_invite_works_for_one_person_only(
    home: Home, ada: AsyncClient, cem: AsyncClient, dan: AsyncClient
) -> None:
    invite = await _invite(ada, home.id)
    first = await cem.post(f"{INVITES}/accept", json={"token": invite["token"]})
    second = await dan.post(f"{INVITES}/accept", json={"token": invite["token"]})

    assert first.status_code == HTTPStatus.OK
    assert second.status_code == HTTPStatus.NOT_FOUND
    assert second.json()["error"]["code"] == "INVITE_NOT_FOUND"
    assert (await get_json(ada, f"{HOUSEHOLDS}/{home.id}/invites"))["data"] == []


async def test_unknown_expired_used_and_revoked_invites_look_identical(
    home: Home, ada: AsyncClient, cem: AsyncClient, clock: FrozenClock
) -> None:
    used = await _invite(ada, home.id)
    await join(ada, cem, home.id)  # a different invite, to put Cem in
    revoked = await _invite(ada, home.id)
    expired = await _invite(ada, home.id)
    await ada.delete(f"{HOUSEHOLDS}/{home.id}/invites/{revoked['id']}")
    # `used` is only used once someone accepts it.
    other = await _invite(ada, home.id)
    clock.advance(timedelta(days=7, seconds=1))
    expired_response = await cem.post(f"{INVITES}/preview", json={"token": expired["token"]})

    responses = [
        await cem.post(f"{INVITES}/preview", json={"token": token})
        for token in ("not-a-real-token", revoked["token"], expired["token"], other["token"])
    ]

    assert used["token"] != other["token"]
    assert expired_response.status_code == HTTPStatus.NOT_FOUND
    assert {response.status_code for response in responses} == {HTTPStatus.NOT_FOUND}
    assert len({response.text for response in responses}) == 1
    accepted = await cem.post(f"{INVITES}/accept", json={"token": revoked["token"]})
    assert accepted.status_code == HTTPStatus.NOT_FOUND
    assert accepted.text == responses[0].text


async def test_an_invite_is_still_good_just_before_it_expires(
    home: Home, ada: AsyncClient, cem: AsyncClient, clock: FrozenClock
) -> None:
    invite = await _invite(ada, home.id)
    clock.advance(timedelta(days=7) - timedelta(seconds=1))

    response = await cem.post(f"{INVITES}/accept", json={"token": invite["token"]})

    assert response.status_code == HTTPStatus.OK


async def test_a_member_can_revoke_any_open_invite(
    home: Home, ada: AsyncClient, bob: AsyncClient, cem: AsyncClient
) -> None:
    invite = await _invite(ada, home.id)

    revoked = await bob.delete(f"{HOUSEHOLDS}/{home.id}/invites/{invite['id']}")
    again = await bob.delete(f"{HOUSEHOLDS}/{home.id}/invites/{invite['id']}")
    accepted = await cem.post(f"{INVITES}/accept", json={"token": invite["token"]})

    assert revoked.status_code == HTTPStatus.NO_CONTENT
    assert again.status_code == HTTPStatus.NOT_FOUND
    assert accepted.status_code == HTTPStatus.NOT_FOUND


async def test_accepting_when_already_a_member_keeps_the_invite_open(
    home: Home, ada: AsyncClient, bob: AsyncClient, cem: AsyncClient
) -> None:
    invite = await _invite(ada, home.id)

    response = await bob.post(f"{INVITES}/accept", json={"token": invite["token"]})

    assert response.status_code == HTTPStatus.CONFLICT
    assert response.json()["error"]["code"] == "ALREADY_MEMBER"
    assert (await cem.post(f"{INVITES}/accept", json={"token": invite["token"]})).status_code == (
        HTTPStatus.OK
    )


async def test_a_household_holds_at_most_twenty_active_members(
    ada: AsyncClient, cem: AsyncClient, app: Any, clock: FrozenClock
) -> None:
    created = await create_household(ada)
    for number in range(MAX_ACTIVE_MEMBERS - 1):
        async with await make_client(app) as person:
            clock.advance(timedelta(seconds=61))  # sign-ups are rate limited per minute
            await sign_up(person, f"person{number}@example.com", f"Person {number}")
            await join(ada, person, created["id"])
    invite = await _invite(ada, created["id"])

    response = await cem.post(f"{INVITES}/accept", json={"token": invite["token"]})

    assert response.status_code == HTTPStatus.CONFLICT
    assert response.json()["error"]["code"] == "HOUSEHOLD_FULL"
    assert (await get_json(ada, f"{HOUSEHOLDS}/{created['id']}"))["member_count"] == 20


async def test_open_invites_are_capped(home: Home, ada: AsyncClient) -> None:
    for _ in range(20):
        await _invite(ada, home.id)

    response = await ada.post(f"{HOUSEHOLDS}/{home.id}/invites")

    assert response.status_code == HTTPStatus.CONFLICT
    assert response.json()["error"]["code"] == "TOO_MANY_INVITES"


async def test_guessing_tokens_is_rate_limited(ada: AsyncClient) -> None:
    statuses = [
        (await ada.post(f"{INVITES}/preview", json={"token": f"guess-{n}"})).status_code
        for n in range(12)
    ]

    assert statuses[:10] == [HTTPStatus.NOT_FOUND] * 10
    assert statuses[10:] == [HTTPStatus.TOO_MANY_REQUESTS] * 2


async def test_the_limit_is_per_user_and_resets_with_time(
    ada: AsyncClient, cem: AsyncClient, clock: FrozenClock
) -> None:
    for n in range(10):
        await ada.post(f"{INVITES}/accept", json={"token": f"guess-{n}"})

    assert (await ada.post(f"{INVITES}/accept", json={"token": "x"})).status_code == 429
    assert (await cem.post(f"{INVITES}/accept", json={"token": "x"})).status_code == 404
    clock.advance(timedelta(seconds=61))
    assert (await ada.post(f"{INVITES}/accept", json={"token": "x"})).status_code == 404


@pytest.mark.parametrize("path", ["preview", "accept"])
@pytest.mark.parametrize("body", [{}, {"token": ""}, {"token": "x" * 201}, {"token": "a", "x": 1}])
async def test_invite_endpoints_validate_the_body(
    ada: AsyncClient, path: str, body: dict[str, Any]
) -> None:
    response = await ada.post(f"{INVITES}/{path}", json=body)

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_the_token_is_not_accepted_in_the_url(ada: AsyncClient, home: Home) -> None:
    invite = await _invite(ada, home.id)

    response = await ada.post(f"{INVITES}/accept/{invite['token']}")

    assert response.status_code in (HTTPStatus.NOT_FOUND, HTTPStatus.METHOD_NOT_ALLOWED)


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("POST", f"{INVITES}/preview"),
        ("POST", f"{INVITES}/accept"),
        ("GET", HOUSEHOLDS),
        ("POST", HOUSEHOLDS),
    ],
)
async def test_invite_endpoints_need_a_signed_in_user(app: Any, method: str, path: str) -> None:
    async with await make_client(app) as anonymous:
        response = await anonymous.request(method, path, json={"token": "x", "name": "x"})

    assert response.status_code == HTTPStatus.UNAUTHORIZED
