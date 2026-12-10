from http import HTTPStatus

from app.core.errors import AppError, ConflictError, NotFoundError


class BudgetNotFoundError(NotFoundError):
    """Also raised for another user's budget, so its existence is never revealed."""

    code = "BUDGET_NOT_FOUND"

    def __init__(self) -> None:
        super().__init__("Budget not found")


class BudgetAlreadyExistsError(ConflictError):
    code = "BUDGET_ALREADY_EXISTS"

    def __init__(self) -> None:
        super().__init__("This category already has a budget for this month")


class InvalidBudgetError(AppError):
    """A rule the request body alone can't check (category ownership and kind)."""

    status_code = HTTPStatus.UNPROCESSABLE_ENTITY
    code = "INVALID_BUDGET"
