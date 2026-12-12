from http import HTTPStatus

from app.core.errors import AppError


class InvalidSubscriptionError(AppError):
    """The service or plan is not in the catalogue (any more)."""

    status_code = HTTPStatus.UNPROCESSABLE_ENTITY
    code = "INVALID_SUBSCRIPTION"
