"""Profile and account settings for the signed-in user."""

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.core.security import hash_password, hash_session_token, verify_password
from app.models import User
from app.modules.auth import repository as sessions
from app.modules.households import service as households
from app.modules.receipts.cleanup import discard_receipts_of_user
from app.modules.receipts.storage import ReceiptStore
from app.modules.users import repository as users
from app.modules.users.errors import InvalidPasswordError
from app.modules.users.schemas import AccountDelete, PasswordChange, UserUpdate


def _require_password(user: User, password: str) -> None:
    if not verify_password(user.password_hash, password):
        raise InvalidPasswordError


async def update_profile(session: AsyncSession, user: User, data: UserUpdate) -> User:
    """Apply only the fields the client sent."""
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(user, field, value)
    await session.flush()
    if "name" in data.model_fields_set:
        await households.rename_in_households(session, user)
    # `updated_at` is set by the database, so reload it rather than leave it expired.
    await session.refresh(user)
    return user


async def complete_setup(session: AsyncSession, user: User, clock: Clock) -> User:
    """Mark the first-time setup as done. Calling it again keeps the first completion time."""
    if user.setup_completed_at is None:
        user.setup_completed_at = clock.now()
        await session.flush()
        await session.refresh(user)
    return user


async def change_password(
    session: AsyncSession, user: User, data: PasswordChange, *, current_token: str | None
) -> None:
    """Set a new password and sign out every other session; the current one stays signed in."""
    _require_password(user, data.current_password)
    user.password_hash = hash_password(data.new_password)
    keep_session_id = None
    if current_token is not None:
        current = await sessions.get_session_by_token_hash(
            session, hash_session_token(current_token)
        )
        keep_session_id = current.id if current is not None else None
    await sessions.delete_user_sessions(session, user.id, keep_session_id=keep_session_id)


async def delete_account(
    session: AsyncSession, user: User, store: ReceiptStore, data: AccountDelete, clock: Clock
) -> None:
    """Delete the user and, through FK cascades, all of their data (sessions included). Their
    receipt files are removed once the deletion has committed.

    Households are the exception: the user's member rows stay (name only, no user) so the others'
    balances still add up, and their shared expenses stay as fixed records. A household nobody
    is left in is deleted."""
    _require_password(user, data.password)
    await discard_receipts_of_user(session, store, user.id)
    await households.leave_all_households(session, user, clock)
    await users.delete_user(session, user.id)
