from http import HTTPStatus

from app.core.errors import AppError


class InvalidStatsQueryError(AppError):
    """A date range or currency the query parameters alone can't check."""

    status_code = HTTPStatus.UNPROCESSABLE_ENTITY
    code = "INVALID_STATS_QUERY"
