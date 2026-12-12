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


async def log_in(client: AsyncClient, email: str) -> None:
    """Start a new session, e.g. after a test moved the clock past the old one's expiry."""
    response = await client.post("/api/v1/auth/login", json={"email": email, "password": PASSWORD})
    assert response.status_code == HTTPStatus.OK, response.text
