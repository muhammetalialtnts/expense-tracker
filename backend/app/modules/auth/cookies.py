"""The session cookie: httpOnly, SameSite=Lax, and Secure outside development and tests."""

from datetime import datetime

from fastapi import Response

from app.core.config import Settings

COOKIE_PATH = "/"


def set_session_cookie(
    response: Response, settings: Settings, token: str, expires_at: datetime, now: datetime
) -> None:
    response.set_cookie(
        key=settings.session_cookie_name,
        value=token,
        max_age=int((expires_at - now).total_seconds()),
        expires=expires_at,
        path=COOKIE_PATH,
        httponly=True,
        secure=settings.is_production,
        samesite="lax",
    )


def clear_session_cookie(response: Response, settings: Settings) -> None:
    response.delete_cookie(
        key=settings.session_cookie_name,
        path=COOKIE_PATH,
        httponly=True,
        secure=settings.is_production,
        samesite="lax",
    )
