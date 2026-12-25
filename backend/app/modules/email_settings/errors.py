from app.core.errors import AppError, NotFoundError, ServiceUnavailableError


class EmailUnavailableError(ServiceUnavailableError):
    code = "EMAIL_UNAVAILABLE"

    def __init__(self) -> None:
        super().__init__("This server cannot send emails")


class ConfirmationInvalidError(AppError):
    code = "CONFIRMATION_INVALID"

    def __init__(self) -> None:
        super().__init__("This confirmation link is not valid or has expired")


class ConfirmationNotNeededError(AppError):
    code = "CONFIRMATION_NOT_NEEDED"

    def __init__(self) -> None:
        super().__init__("Emails are off, or the address is already confirmed")


class UnsubscribeLinkInvalidError(NotFoundError):
    code = "UNSUBSCRIBE_LINK_INVALID"

    def __init__(self) -> None:
        super().__init__("This unsubscribe link is not valid")
