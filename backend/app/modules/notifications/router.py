import uuid
from http import HTTPStatus

from fastapi import APIRouter

from app.core.clock import ClockDep
from app.core.db import DbSession
from app.core.openapi import NOT_FOUND, UNAUTHORIZED
from app.core.pagination import Page, PageMeta, PageParamsDep
from app.modules.auth.dependencies import CurrentUser
from app.modules.notifications import service
from app.modules.notifications.schemas import NotificationRead, NotificationsDelete, UnreadCount

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("", response_model=Page[NotificationRead], responses={**UNAUTHORIZED})
async def list_notifications(
    user: CurrentUser, session: DbSession, clock: ClockDep, page: PageParamsDep
) -> Page[NotificationRead]:
    """Newest first, including anything that has happened since the last look."""
    notifications, total = await service.list_notifications(
        session, user, clock, limit=page.page_size, offset=page.offset
    )
    return Page(
        data=[NotificationRead.model_validate(item) for item in notifications],
        meta=PageMeta(page=page.page, page_size=page.page_size, total=total),
    )


@router.get("/unread-count", response_model=UnreadCount, responses={**UNAUTHORIZED})
async def get_unread_count(user: CurrentUser, session: DbSession, clock: ClockDep) -> UnreadCount:
    return UnreadCount(unread_count=await service.count_unread(session, user, clock))


@router.post("/read-all", status_code=HTTPStatus.NO_CONTENT, responses={**UNAUTHORIZED})
async def mark_all_notifications_read(
    user: CurrentUser, session: DbSession, clock: ClockDep
) -> None:
    await service.mark_all_read(session, user, clock)


@router.post("/delete", status_code=HTTPStatus.NO_CONTENT, responses={**UNAUTHORIZED})
async def delete_notifications(
    data: NotificationsDelete, user: CurrentUser, session: DbSession, clock: ClockDep
) -> None:
    """Delete the selected notifications. Ids that don't exist are ignored."""
    await service.delete_notifications(session, user, clock, data.ids)


@router.get(
    "/{notification_id}",
    response_model=NotificationRead,
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def get_notification(
    notification_id: uuid.UUID, user: CurrentUser, session: DbSession
) -> NotificationRead:
    """One notification. Reading it here does not mark it as read."""
    notification = await service.get_notification(session, user, notification_id)
    return NotificationRead.model_validate(notification)


@router.post(
    "/{notification_id}/read",
    response_model=NotificationRead,
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def mark_notification_read(
    notification_id: uuid.UUID, user: CurrentUser, session: DbSession, clock: ClockDep
) -> NotificationRead:
    notification = await service.mark_read(session, user, clock, notification_id)
    return NotificationRead.model_validate(notification)


@router.delete(
    "/{notification_id}",
    status_code=HTTPStatus.NO_CONTENT,
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def delete_notification(
    notification_id: uuid.UUID, user: CurrentUser, session: DbSession, clock: ClockDep
) -> None:
    await service.delete_notification(session, user, clock, notification_id)
