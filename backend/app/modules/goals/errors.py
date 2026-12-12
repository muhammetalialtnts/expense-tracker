from app.core.errors import ConflictError, NotFoundError


class GoalNotFoundError(NotFoundError):
    """Also raised for another user's goal, so its existence is never revealed."""

    code = "GOAL_NOT_FOUND"

    def __init__(self) -> None:
        super().__init__("Savings goal not found")


class GoalEntryNotFoundError(NotFoundError):
    code = "GOAL_ENTRY_NOT_FOUND"

    def __init__(self) -> None:
        super().__init__("Savings goal entry not found")


class GoalBalanceTooLowError(ConflictError):
    """Taking money out, or deleting a deposit, would leave less than nothing in the goal."""

    code = "GOAL_BALANCE_TOO_LOW"

    def __init__(self) -> None:
        super().__init__("This would leave less than zero saved in the goal")


class GoalCurrencyLockedError(ConflictError):
    code = "GOAL_CURRENCY_LOCKED"

    def __init__(self) -> None:
        super().__init__("The currency cannot change once money has been added to the goal")
