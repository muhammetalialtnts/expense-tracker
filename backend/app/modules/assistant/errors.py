from http import HTTPStatus

from app.core.errors import AppError


class SummaryMonthInFutureError(AppError):
    status_code = HTTPStatus.UNPROCESSABLE_ENTITY
    code = "SUMMARY_MONTH_IN_FUTURE"

    def __init__(self) -> None:
        super().__init__("A summary cannot be written for a month that has not begun")


class NothingToSummarizeError(AppError):
    """The month has no income or expenses, so there is nothing to say (and no AI use is spent)."""

    status_code = HTTPStatus.UNPROCESSABLE_ENTITY
    code = "NOTHING_TO_SUMMARIZE"

    def __init__(self) -> None:
        super().__init__("There are no income or expenses in that month to summarize")
