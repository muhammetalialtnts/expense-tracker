from typing import Annotated

from fastapi import Depends, Request

from app.core.clock import ClockDep
from app.core.config import SettingsDep
from app.modules.email_settings.service import ConfirmationSender


def get_confirmation_sender(
    request: Request, settings: SettingsDep, clock: ClockDep
) -> ConfirmationSender:
    state = request.app.state
    return ConfirmationSender(
        mailer=state.mailer,
        limiter=state.email_rate_limiter,
        session_factory=state.session_factory,
        clock=clock,
        origin=str(settings.frontend_origin).rstrip("/"),
    )


ConfirmationSenderDep = Annotated[ConfirmationSender, Depends(get_confirmation_sender)]
