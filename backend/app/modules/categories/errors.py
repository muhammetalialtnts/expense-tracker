from http import HTTPStatus

from app.core.errors import AppError, ConflictError, NotFoundError


class CategoryNotFoundError(NotFoundError):
    """Also raised for another user's category, so its existence is never revealed."""

    code = "CATEGORY_NOT_FOUND"

    def __init__(self) -> None:
        super().__init__("Category not found")


class CategoryNameTakenError(ConflictError):
    code = "CATEGORY_NAME_TAKEN"

    def __init__(self) -> None:
        super().__init__("A category with this name already exists here")


class CategoryHasSubcategoriesError(ConflictError):
    code = "CATEGORY_HAS_SUBCATEGORIES"

    def __init__(self) -> None:
        super().__init__("Move or delete this category's subcategories first")


class CategoryHasTransactionsError(ConflictError):
    code = "CATEGORY_HAS_TRANSACTIONS"

    def __init__(self) -> None:
        super().__init__(
            "This category has transactions or recurring payments; "
            "choose a replacement_id to move them to"
        )


class InvalidReplacementCategoryError(AppError):
    status_code = HTTPStatus.UNPROCESSABLE_ENTITY
    code = "INVALID_REPLACEMENT_CATEGORY"


class InvalidParentCategoryError(AppError):
    status_code = HTTPStatus.UNPROCESSABLE_ENTITY
    code = "INVALID_PARENT_CATEGORY"
