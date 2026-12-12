from app.core.errors import NotFoundError


class NotificationNotFoundError(NotFoundError):
    """Also raised for another user's notification, so its existence is never revealed."""

    code = "NOTIFICATION_NOT_FOUND"

    def __init__(self) -> None:
        super().__init__("Notification not found")
