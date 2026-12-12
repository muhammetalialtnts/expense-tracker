from http import HTTPStatus

from app.core.errors import AppError, ConflictError, NotFoundError
from app.domain.receipts import MAX_RECEIPT_BYTES, MAX_RECEIPTS_PER_TRANSACTION


class ReceiptNotFoundError(NotFoundError):
    """Also raised for another user's receipt, so its existence is never revealed."""

    code = "RECEIPT_NOT_FOUND"

    def __init__(self) -> None:
        super().__init__("Receipt not found")


class ReceiptFileMissingError(NotFoundError):
    code = "RECEIPT_FILE_MISSING"

    def __init__(self) -> None:
        super().__init__("The file of this receipt is no longer available")


class ReceiptTooLargeError(AppError):
    status_code = HTTPStatus.REQUEST_ENTITY_TOO_LARGE
    code = "RECEIPT_TOO_LARGE"

    def __init__(self) -> None:
        super().__init__(f"A receipt can be at most {MAX_RECEIPT_BYTES // (1024 * 1024)} MB")


class EmptyReceiptError(AppError):
    status_code = HTTPStatus.UNPROCESSABLE_ENTITY
    code = "RECEIPT_EMPTY"

    def __init__(self) -> None:
        super().__init__("The file is empty")


class UnsupportedReceiptTypeError(AppError):
    status_code = HTTPStatus.UNSUPPORTED_MEDIA_TYPE
    code = "RECEIPT_TYPE_NOT_SUPPORTED"

    def __init__(self, message: str = "Only JPG, PNG, WebP and PDF files are accepted") -> None:
        super().__init__(message)


class TooManyReceiptsError(ConflictError):
    code = "TOO_MANY_RECEIPTS"

    def __init__(self) -> None:
        super().__init__(f"A transaction can have at most {MAX_RECEIPTS_PER_TRANSACTION} receipts")
