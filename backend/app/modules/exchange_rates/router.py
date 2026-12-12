from fastapi import APIRouter

from app.core.clock import ClockDep
from app.core.db import DbSession
from app.core.openapi import UNAUTHORIZED
from app.modules.auth.dependencies import CurrentUser
from app.modules.exchange_rates import service
from app.modules.exchange_rates.schemas import LatestRateRead, LatestRatesRead

router = APIRouter(prefix="/exchange-rates", tags=["exchange-rates"])


@router.get("/latest", response_model=LatestRatesRead, responses={**UNAUTHORIZED})
async def get_latest_rates(
    user: CurrentUser, session: DbSession, clock: ClockDep
) -> LatestRatesRead:
    """The newest rate of each currency in the user's default currency. Empty while there are no
    rates, or none for the default currency."""
    latest = await service.latest_rates(session, user, clock)
    return LatestRatesRead(
        base_currency=user.default_currency,
        rate_date=latest.rate_date,
        rates=[
            LatestRateRead(currency=currency, rate=rate) for currency, rate in latest.rates.items()
        ],
    )
