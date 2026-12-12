"""The one place that decides who may see a household: its active members.

Every household endpoint starts here. A user who is not an active member gets the same 404 as for
a household that does not exist, and every later query is filtered by the household id found
here, so an id that belongs to another household is simply not found.
"""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import HouseholdMember, User
from app.modules.households import repository
from app.modules.households.errors import HouseholdNotFoundError


async def require_member(
    session: AsyncSession, user: User, household_id: uuid.UUID, *, lock: bool = False
) -> HouseholdMember:
    """The user's active member row in the household, or 404.

    With `lock` the household's row lock is taken first (see `repository.lock_household`) and the
    membership is read again afterwards, so someone who left while we waited is turned away."""
    member = await repository.get_active_member(session, household_id, user.id)
    if member is None:
        raise HouseholdNotFoundError
    if not lock:
        return member
    if await repository.lock_household(session, household_id) is None:
        raise HouseholdNotFoundError
    member = await repository.get_active_member(session, household_id, user.id)
    if member is None:
        raise HouseholdNotFoundError
    return member
