import uuid
from http import HTTPStatus

from fastapi import APIRouter

from app.core.clock import Clock, ClockDep
from app.core.db import DbSession
from app.core.openapi import CONFLICT, NOT_FOUND, UNAUTHORIZED, UNPROCESSABLE
from app.core.pagination import Page, PageMeta, PageParamsDep
from app.domain.dates import parse_timezone, today_in
from app.domain.savings_goal import goal_progress, monthly_saving
from app.models import SavingsGoalEntry, User
from app.modules.auth.dependencies import CurrentUser
from app.modules.goals import service
from app.modules.goals.repository import GoalWithSaved
from app.modules.goals.schemas import EntryCreate, EntryRead, GoalCreate, GoalRead, GoalUpdate

router = APIRouter(prefix="/savings-goals", tags=["savings-goals"])


def to_goal_read(found: GoalWithSaved, user: User, clock: Clock) -> GoalRead:
    goal = found.goal
    progress = goal_progress(target_minor=goal.target_amount_minor, saved_minor=found.saved_minor)
    saving = monthly_saving(
        remaining_minor=progress.remaining_minor,
        today=today_in(parse_timezone(user.timezone), clock.now()),
        target_date=goal.target_date,
    )
    return GoalRead(
        id=goal.id,
        name=goal.name,
        target_amount_minor=goal.target_amount_minor,
        currency=goal.currency,
        target_date=goal.target_date,
        saved_minor=found.saved_minor,
        remaining_minor=progress.remaining_minor,
        is_reached=progress.is_reached,
        percent_saved=progress.percent_saved,
        monthly_plan=saving.plan,
        monthly_amount_minor=saving.amount_minor,
        created_at=goal.created_at,
        updated_at=goal.updated_at,
    )


def to_entry_read(entry: SavingsGoalEntry) -> EntryRead:
    return EntryRead.model_validate(entry, from_attributes=True)


@router.get("", response_model=Page[GoalRead], responses={**UNAUTHORIZED})
async def list_goals(
    user: CurrentUser, session: DbSession, clock: ClockDep, page: PageParamsDep
) -> Page[GoalRead]:
    """Goals with a target date first (soonest first), then the others."""
    goals, total = await service.list_goals(session, user, limit=page.page_size, offset=page.offset)
    return Page(
        data=[to_goal_read(found, user, clock) for found in goals],
        meta=PageMeta(page=page.page, page_size=page.page_size, total=total),
    )


@router.post(
    "",
    response_model=GoalRead,
    status_code=HTTPStatus.CREATED,
    responses={**UNAUTHORIZED, **UNPROCESSABLE},
)
async def create_goal(
    data: GoalCreate, user: CurrentUser, session: DbSession, clock: ClockDep
) -> GoalRead:
    return to_goal_read(await service.create_goal(session, user, data), user, clock)


@router.get("/{goal_id}", response_model=GoalRead, responses={**UNAUTHORIZED, **NOT_FOUND})
async def get_goal(
    goal_id: uuid.UUID, user: CurrentUser, session: DbSession, clock: ClockDep
) -> GoalRead:
    return to_goal_read(await service.get_goal(session, user, goal_id), user, clock)


@router.patch(
    "/{goal_id}",
    response_model=GoalRead,
    responses={**UNAUTHORIZED, **NOT_FOUND, **CONFLICT, **UNPROCESSABLE},
)
async def update_goal(
    goal_id: uuid.UUID,
    data: GoalUpdate,
    user: CurrentUser,
    session: DbSession,
    clock: ClockDep,
) -> GoalRead:
    return to_goal_read(await service.update_goal(session, user, goal_id, data), user, clock)


@router.delete(
    "/{goal_id}",
    status_code=HTTPStatus.NO_CONTENT,
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def delete_goal(goal_id: uuid.UUID, user: CurrentUser, session: DbSession) -> None:
    """Deletes the goal and its entries. Accounts and transactions are not touched."""
    await service.delete_goal(session, user, goal_id)


@router.get(
    "/{goal_id}/entries",
    response_model=Page[EntryRead],
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def list_entries(
    goal_id: uuid.UUID, user: CurrentUser, session: DbSession, page: PageParamsDep
) -> Page[EntryRead]:
    """The money put into and taken out of a goal, newest first."""
    entries, total = await service.list_entries(
        session, user, goal_id, limit=page.page_size, offset=page.offset
    )
    return Page(
        data=[to_entry_read(entry) for entry in entries],
        meta=PageMeta(page=page.page, page_size=page.page_size, total=total),
    )


@router.post(
    "/{goal_id}/entries",
    response_model=EntryRead,
    status_code=HTTPStatus.CREATED,
    responses={**UNAUTHORIZED, **NOT_FOUND, **CONFLICT, **UNPROCESSABLE},
)
async def add_entry(
    goal_id: uuid.UUID,
    data: EntryCreate,
    user: CurrentUser,
    session: DbSession,
    clock: ClockDep,
) -> EntryRead:
    """Adds money (positive) or takes it out (negative). Changes no account or transaction."""
    return to_entry_read(await service.add_entry(session, user, clock, goal_id, data))


@router.delete(
    "/{goal_id}/entries/{entry_id}",
    status_code=HTTPStatus.NO_CONTENT,
    responses={**UNAUTHORIZED, **NOT_FOUND, **CONFLICT},
)
async def delete_entry(
    goal_id: uuid.UUID, entry_id: uuid.UUID, user: CurrentUser, session: DbSession
) -> None:
    await service.delete_entry(session, user, goal_id, entry_id)
