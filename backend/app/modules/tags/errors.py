from app.core.errors import ConflictError, NotFoundError


class TagNotFoundError(NotFoundError):
    """Also raised for another user's tag, so its existence is never revealed."""

    code = "TAG_NOT_FOUND"

    def __init__(self) -> None:
        super().__init__("Tag not found")


class TagNameTakenError(ConflictError):
    code = "TAG_NAME_TAKEN"

    def __init__(self) -> None:
        super().__init__("You already have a tag with this name")
