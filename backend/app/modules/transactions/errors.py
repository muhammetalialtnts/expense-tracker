from http import HTTPStatus

from app.core.errors import AppError, NotFoundError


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
