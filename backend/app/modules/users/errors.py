from app.core.errors import AppError, ConflictError


class EmailAlreadyRegisteredError(ConflictError):
    code = "EMAIL_ALREADY_REGISTERED"

    def __init__(self) -> None:
        super().__init__("An account with this email already exists")


class InvalidPasswordError(AppError):
    """The password confirming a sensitive change was wrong.

    400 rather than 401: the session is still valid, and clients treat 401 as "signed out"."""

    code = "INVALID_PASSWORD"

    def __init__(self) -> None:
        super().__init__("The password is incorrect")
