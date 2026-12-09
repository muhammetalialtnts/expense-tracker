from app.core.errors import UnauthorizedError


class InvalidCredentialsError(UnauthorizedError):
    code = "INVALID_CREDENTIALS"

    def __init__(self) -> None:
        # Same message for unknown email and wrong password, so accounts can't be discovered.
        super().__init__("Invalid email or password")


class NotAuthenticatedError(UnauthorizedError):
    code = "NOT_AUTHENTICATED"

    def __init__(self) -> None:
        super().__init__("You need to sign in")
