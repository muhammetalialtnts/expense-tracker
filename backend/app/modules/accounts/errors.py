from app.core.errors import ConflictError, NotFoundError


class AccountNotFoundError(NotFoundError):
    """Also raised for another user's account, so its existence is never revealed."""

    code = "ACCOUNT_NOT_FOUND"

    def __init__(self) -> None:
        super().__init__("Account not found")


class AccountNameTakenError(ConflictError):
    code = "ACCOUNT_NAME_TAKEN"

    def __init__(self) -> None:
        super().__init__("You already have an account with this name")


class AccountHasTransactionsError(ConflictError):
    code = "ACCOUNT_HAS_TRANSACTIONS"

    def __init__(self) -> None:
        super().__init__("This account has transactions; archive it instead of deleting it")


class AccountHasRecurringPaymentsError(ConflictError):
    code = "ACCOUNT_HAS_RECURRING_PAYMENTS"

    def __init__(self) -> None:
        super().__init__("Recurring payments use this account; move or delete them first")
