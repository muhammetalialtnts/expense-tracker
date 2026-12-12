"""Helpers for savings goal tests. Today is 2026-01-15 (UTC) unless a test moves the clock."""

from typing import Any

from httpx import AsyncClient

from tests.integration.conftest import post_json

GOALS = "/api/v1/savings-goals"


async def make_goal(client: AsyncClient, **overrides: Any) -> dict[str, Any]:
    """A 1,000.00 USD goal without a date."""
    body = {"name": "Holiday", "target_amount_minor": 100_000, "currency": "USD", **overrides}
    return await post_json(client, GOALS, body)


async def add_money(
    client: AsyncClient, goal_id: str, amount_minor: int, **overrides: Any
) -> dict[str, Any]:
    return await post_json(
        client, f"{GOALS}/{goal_id}/entries", {"amount_minor": amount_minor, **overrides}
    )


async def get_goal(client: AsyncClient, goal_id: str) -> dict[str, Any]:
    response = await client.get(f"{GOALS}/{goal_id}")
    result: dict[str, Any] = response.json()
    return result
