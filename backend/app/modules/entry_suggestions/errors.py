from http import HTTPStatus

from app.core.errors import AppError


class NotAReceiptError(AppError):
    status_code = HTTPStatus.UNPROCESSABLE_ENTITY
    code = "NOT_A_RECEIPT"

    def __init__(self) -> None:
        super().__init__("This does not look like a receipt")


class NotAnEntryError(AppError):
    status_code = HTTPStatus.UNPROCESSABLE_ENTITY
    code = "NOT_AN_ENTRY"

    def __init__(self) -> None:
        super().__init__("This is not an expense or income that can be added here")
