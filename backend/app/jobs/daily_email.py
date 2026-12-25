"""The daily email job: one email with the new notifications to everyone who asked for it."""

import logging
from dataclasses import dataclass

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.clock import Clock
from app.core.mailer import EmailFailedError, Mailer
from app.modules.daily_email import repository
from app.modules.daily_email.service import send_daily_email

logger = logging.getLogger(__name__)

#: After this many failures in a row the mail service is taken to be down. Everyone left out gets
#: their notifications with the next day's email.
MAX_FAILURES_IN_A_ROW = 3


@dataclass(frozen=True)
class DailyEmailSummary:
    sent: int = 0
    failed: int = 0


async def run_daily_email_job(
    session_factory: async_sessionmaker[AsyncSession], mailer: Mailer, clock: Clock, origin: str
) -> DailyEmailSummary:
    """One run. A second one on the same day sends nothing to those who had their email."""
    async with session_factory() as session:
        recipient_ids = await repository.list_recipient_ids(session)
    sent = failed = failed_in_a_row = 0
    for user_id in recipient_ids:
        try:
            has_sent = await send_daily_email(
                session_factory, mailer, clock, origin=origin, user_id=user_id
            )
        except EmailFailedError:
            failed += 1
            failed_in_a_row += 1
            if failed_in_a_row == MAX_FAILURES_IN_A_ROW:
                logger.warning("Daily email job stopped: the mail service keeps failing")
                break
        # Deliberately broad: one broken account must not keep everyone else's email back.
        except Exception:
            logger.exception("Daily email job failed for user %s", user_id)
            failed += 1
        else:
            if has_sent:
                sent += 1
                failed_in_a_row = 0
    logger.info("Daily email job sent %d emails, %d failed", sent, failed)
    return DailyEmailSummary(sent=sent, failed=failed)
