"""Who owes what, worked out in SQL from the household's expenses, shares and settlements.

For each member and currency: what they paid, minus their shares, plus the settlements they sent,
minus the ones they received. Positive means they are owed money. Because shares add up to each
expense and a settlement is sent and received once, the balances of one currency add up to zero.
Currencies are never mixed.
"""

import uuid
from dataclasses import dataclass

from sqlalchemy import BigInteger, cast, func, select, union_all
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.splitting import Payment, suggest_payments
from app.models import HouseholdSettlement, SharedExpense, SharedExpenseShare


@dataclass(frozen=True)
class MemberBalance:
    member_id: uuid.UUID
    currency: str
    amount_minor: int


@dataclass(frozen=True)
class CurrencyPayment:
    currency: str
    payment: Payment


async def member_balances(session: AsyncSession, household_id: uuid.UUID) -> list[MemberBalance]:
    """One row per member and currency that has any activity, ordered by currency then member."""
    paid = select(
        SharedExpense.payer_member_id.label("member_id"),
        SharedExpense.currency.label("currency"),
        SharedExpense.amount_minor.label("amount"),
    ).where(SharedExpense.household_id == household_id)
    owed = (
        select(
            SharedExpenseShare.member_id.label("member_id"),
            SharedExpense.currency.label("currency"),
            (-SharedExpenseShare.amount_minor).label("amount"),
        )
        .join(SharedExpense, SharedExpense.id == SharedExpenseShare.shared_expense_id)
        .where(SharedExpense.household_id == household_id)
    )
    sent = select(
        HouseholdSettlement.from_member_id.label("member_id"),
        HouseholdSettlement.currency.label("currency"),
        HouseholdSettlement.amount_minor.label("amount"),
    ).where(HouseholdSettlement.household_id == household_id)
    received = select(
        HouseholdSettlement.to_member_id.label("member_id"),
        HouseholdSettlement.currency.label("currency"),
        (-HouseholdSettlement.amount_minor).label("amount"),
    ).where(HouseholdSettlement.household_id == household_id)

    movements = union_all(paid, owed, sent, received).subquery("movements")
    statement = (
        select(
            movements.c.member_id,
            movements.c.currency,
            # SUM(bigint) is numeric in Postgres; amounts are bounded, so bigint is safe.
            cast(func.sum(movements.c.amount), BigInteger),
        )
        .group_by(movements.c.member_id, movements.c.currency)
        .order_by(movements.c.currency, movements.c.member_id)
    )
    return [MemberBalance(*row) for row in await session.execute(statement)]


def suggest_by_currency(balances: list[MemberBalance]) -> list[CurrencyPayment]:
    """Who should pay whom to settle up, computed separately for each currency."""
    by_currency: dict[str, dict[uuid.UUID, int]] = {}
    for balance in balances:
        by_currency.setdefault(balance.currency, {})[balance.member_id] = balance.amount_minor
    return [
        CurrencyPayment(currency, payment)
        for currency in sorted(by_currency)
        for payment in suggest_payments(by_currency[currency])
    ]
