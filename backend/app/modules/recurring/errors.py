from http import HTTPStatus

from app.core.errors import AppError, ConflictError, NotFoundError


class RecurringPaymentNotFoundError(NotFoundError):
    """Also raised for another user's payment, so its existence is never revealed."""

    code = "RECURRING_PAYMENT_NOT_FOUND"

    def __init__(self) -> None:
        super().__init__("Recurring payment not found")


class InvalidRecurringPaymentError(AppError):
    """A rule the request body alone can't check (ownership, category kind, schedule)."""

    status_code = HTTPStatus.UNPROCESSABLE_ENTITY
    code = "INVALID_RECURRING_PAYMENT"


class RecurringPaymentNotActiveError(ConflictError):
    code = "RECURRING_PAYMENT_NOT_ACTIVE"

    def __init__(self) -> None:
        super().__init__("Only an active recurring payment can be paid or paused")


class RecurringPaymentNotPausedError(ConflictError):
    code = "RECURRING_PAYMENT_NOT_PAUSED"

    def __init__(self) -> None:
        super().__init__("Only a paused recurring payment can be resumed")


class NotLastPaymentError(ConflictError):
    """The transaction isn't the payment's latest one (any more): another was paid since, or it
    was already undone or deleted."""

    code = "NOT_LAST_RECURRING_PAYMENT"

    def __init__(self) -> None:
        super().__init__("Only the latest payment of a recurring payment can be undone")
