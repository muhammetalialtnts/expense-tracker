"""Signing users up through the real API, for endpoint tests that need an authenticated client."""

from http import HTTPStatus

from httpx import AsyncClient

PASSWORD = "correct horse battery"


async def sign_up(client: AsyncClient, email: str, name: str = "Test") -> None:
    """Register through `/auth/register`; the client keeps the session cookie."""
    response = await client.post(
        "/api/v1/auth/register", json={"email": email, "password": PASSWORD, "name": name}
    )
    assert response.status_code == HTTPStatus.CREATED, response.text
