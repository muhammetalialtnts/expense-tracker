from app.core.errors import AppError, ConflictError, NotFoundError, ServiceUnavailableError


class ProductNotFoundError(NotFoundError):
    """Also raised for another user's product, so its existence is never revealed."""

    code = "PRODUCT_NOT_FOUND"

    def __init__(self) -> None:
        super().__init__("Tracked product not found")


class ProductLinkUnsupportedError(AppError):
    code = "PRODUCT_LINK_UNSUPPORTED"

    def __init__(self) -> None:
        super().__init__("This is not a product page of a supported shop")


class ProductUnreadableError(ServiceUnavailableError):
    code = "PRODUCT_UNREADABLE"

    def __init__(self) -> None:
        super().__init__("The price could not be read from the shop")


class ProductAlreadyTrackedError(ConflictError):
    code = "PRODUCT_ALREADY_TRACKED"

    def __init__(self) -> None:
        super().__init__("This product is already on the list")


class TooManyProductsError(ConflictError):
    code = "TOO_MANY_PRODUCTS"

    def __init__(self) -> None:
        super().__init__("The list is full; delete a product first")
