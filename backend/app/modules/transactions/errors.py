from http import HTTPStatus

from app.core.errors import AppError, ConflictError, NotFoundError


class TransactionNotFoundError(NotFoundError):
    """Also raised for another user's transaction, so its existence is never revealed."""

    code = "TRANSACTION_NOT_FOUND"

    def __init__(self) -> None:
        super().__init__("Transaction not found")


class InvalidTransactionError(AppError):
    """The request refers to an account or category that can't be used (missing, another user's,
    wrong kind), or describes an impossible transfer."""

    status_code = HTTPStatus.UNPROCESSABLE_ENTITY
    code = "INVALID_TRANSACTION"


class OccurrenceAlreadyPostedError(ConflictError):
    code = "OCCURRENCE_ALREADY_POSTED"

    def __init__(self) -> None:
        super().__init__("This occurrence of the recurring payment has already been recorded")
