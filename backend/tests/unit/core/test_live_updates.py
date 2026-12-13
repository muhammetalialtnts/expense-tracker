"""Against a stand-in for Supabase Realtime; no test talks to the real one."""

import json
import logging
import uuid

import httpx
import pytest

from app.core.live_updates import LiveUpdates

ADA = uuid.UUID(int=1)
BOB = uuid.UUID(int=2)


def make_live_updates(
    seen: list[httpx.Request], *, status: int = 202, secret_key: str = "not-a-real-key"
) -> LiveUpdates:
    def answer(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(status)

    return LiveUpdates(
        project_url="https://project.example.com/",
        secret_key=secret_key,
        publishable_key="publishable",
        transport=httpx.MockTransport(answer),
    )


async def test_sends_one_message_per_user_without_any_data() -> None:
    seen: list[httpx.Request] = []
    live_updates = make_live_updates(seen)

    await live_updates.publish([ADA, BOB], source="tab")

    [request] = seen
    assert str(request.url) == "https://project.example.com/realtime/v1/api/broadcast"
    assert request.headers["apikey"] == "not-a-real-key"
    assert json.loads(request.content) == {
        "messages": [
            {
                "topic": live_updates.topic_of(user_id),
                "event": "changed",
                "payload": {"source": "tab"},
            }
            for user_id in (ADA, BOB)
        ]
    }


async def test_sends_nothing_without_users() -> None:
    seen: list[httpx.Request] = []

    await make_live_updates(seen).publish([])

    assert seen == []


def test_topics_differ_per_user_and_depend_on_the_secret() -> None:
    topic = make_live_updates([]).topic_of(ADA)

    assert topic == make_live_updates([]).topic_of(ADA)
    assert topic != make_live_updates([]).topic_of(BOB)
    assert topic != make_live_updates([], secret_key="another").topic_of(ADA)
    assert str(ADA) not in topic


async def test_a_failure_is_logged_and_not_raised(caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level(logging.WARNING):
        await make_live_updates([], status=500).publish([ADA])

    assert "Live update was not sent" in caplog.text
    assert "not-a-real-key" not in caplog.text
