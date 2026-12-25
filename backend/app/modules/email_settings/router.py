"""`/email-settings`: notifications by email. The links in the emails work without signing in."""

from http import HTTPStatus

from fastapi import APIRouter

from app.core.clock import ClockDep
from app.core.db import DbSession
from app.core.openapi import (
    BAD_REQUEST,
    NOT_FOUND,
    RATE_LIMITED,
    SERVICE_UNAVAILABLE,
    UNAUTHORIZED,
)
from app.modules.auth.dependencies import CurrentUser
from app.modules.email_settings import service
from app.modules.email_settings.dependencies import ConfirmationSenderDep
from app.modules.email_settings.schemas import (
    EmailConfirmation,
    EmailSettingsRead,
    EmailSettingsUpdate,
)

router = APIRouter(prefix="/email-settings", tags=["email-settings"])


@router.get("", response_model=EmailSettingsRead, responses={**UNAUTHORIZED})
async def get_email_settings(
    user: CurrentUser, session: DbSession, sender: ConfirmationSenderDep
) -> EmailSettingsRead:
    return await service.get_status(session, user, is_available=sender.mailer is not None)


@router.put(
    "",
    response_model=EmailSettingsRead,
    responses={**UNAUTHORIZED, **RATE_LIMITED, **SERVICE_UNAVAILABLE},
)
async def update_email_settings(
    data: EmailSettingsUpdate, user: CurrentUser, session: DbSession, sender: ConfirmationSenderDep
) -> EmailSettingsRead:
    """Turning it on sends a link to confirm the address, unless that was done before."""
    await service.update_settings(session, user, data, sender)
    return await service.get_status(session, user, is_available=sender.mailer is not None)


@router.post(
    "/confirmation",
    status_code=HTTPStatus.NO_CONTENT,
    responses={**UNAUTHORIZED, **BAD_REQUEST, **RATE_LIMITED, **SERVICE_UNAVAILABLE},
)
async def resend_confirmation(
    user: CurrentUser, session: DbSession, sender: ConfirmationSenderDep
) -> None:
    await service.resend_confirmation(session, user, sender)


@router.post("/confirm", status_code=HTTPStatus.NO_CONTENT, responses={**BAD_REQUEST})
async def confirm_email(data: EmailConfirmation, session: DbSession, clock: ClockDep) -> None:
    await service.confirm(session, data.token, clock)


# The token is in the path because mail apps call this address themselves for their own
# "unsubscribe" button, and all it can do is turn the emails off.
@router.post("/unsubscribe/{token}", status_code=HTTPStatus.NO_CONTENT, responses={**NOT_FOUND})
async def unsubscribe(token: str, session: DbSession) -> None:
    await service.unsubscribe(session, token)
