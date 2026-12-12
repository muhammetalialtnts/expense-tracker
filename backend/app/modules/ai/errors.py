from http import HTTPStatus

from app.core.errors import AppError, ServiceUnavailableError, TooManyRequestsError


class AiUnavailableError(ServiceUnavailableError):
    """The server has no key for the AI provider, so nobody can use AI features."""

    code = "AI_UNAVAILABLE"

    def __init__(self) -> None:
        super().__init__("AI features are not set up on this server")


class AiDisabledError(AppError):
    """The user has not turned AI features on, so nothing of theirs may be sent."""

    status_code = HTTPStatus.FORBIDDEN
    code = "AI_DISABLED"

    def __init__(self) -> None:
        super().__init__("Turn on AI features in Settings first")


class AiLimitReachedError(TooManyRequestsError):
    code = "AI_LIMIT_REACHED"

    def __init__(self) -> None:
        super().__init__("Today's AI limit is used up")


class AiBusyError(ServiceUnavailableError):
    """The provider is overloaded or our quota there is used up. Trying later may work."""

    code = "AI_BUSY"

    def __init__(self) -> None:
        super().__init__("The AI service is busy, please try again later")


class AiFailedError(AppError):
    """The provider could not be reached, refused, or sent something unusable."""

    status_code = HTTPStatus.BAD_GATEWAY
    code = "AI_FAILED"

    def __init__(self) -> None:
        super().__init__("The AI service did not answer properly")
