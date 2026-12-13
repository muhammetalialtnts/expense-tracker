"""API shapes of households and shared expenses."""

from app.models import HouseholdInvite, HouseholdMember, User
from app.modules.households.balances import CurrencyPayment, MemberBalance
from app.modules.households.expense_repository import SharedExpenseView
from app.modules.households.expense_schemas import (
    BalanceRead,
    BalancesRead,
    PaymentSuggestion,
    SettlementRead,
    SharedExpenseRead,
    ShareRead,
)
from app.modules.households.repository import HouseholdSummary
from app.modules.households.schemas import (
    HouseholdDetail,
    HouseholdRead,
    InviteRead,
    MemberRead,
)
from app.modules.households.settlement_service import SettlementView


def to_household_read(summary: HouseholdSummary) -> HouseholdRead:
    return HouseholdRead(
        id=summary.household.id,
        name=summary.household.name,
        my_member_id=summary.my_member_id,
        member_count=summary.member_count,
        created_at=summary.household.created_at,
    )


def to_household_detail(
    summary: HouseholdSummary, members: list[HouseholdMember], user: User
) -> HouseholdDetail:
    return HouseholdDetail(
        **to_household_read(summary).model_dump(),
        members=[
            MemberRead(
                id=member.id,
                display_name=member.display_name,
                is_active=member.left_at is None,
                is_me=member.user_id == user.id,
                joined_at=member.joined_at,
                left_at=member.left_at,
            )
            for member in members
        ],
    )


def to_invite_read(invite: HouseholdInvite) -> InviteRead:
    return InviteRead(
        id=invite.id,
        invited_by_member_id=invite.invited_by_member_id,
        created_at=invite.created_at,
        expires_at=invite.expires_at,
    )


def to_expense_read(view: SharedExpenseView) -> SharedExpenseRead:
    expense = view.expense
    return SharedExpenseRead(
        id=expense.id,
        household_id=expense.household_id,
        description=expense.description,
        amount_minor=expense.amount_minor,
        currency=expense.currency,
        occurred_on=expense.occurred_on,
        payer_member_id=expense.payer_member_id,
        split_mode=expense.split_mode,
        shares=[ShareRead(member_id=s.member_id, amount_minor=s.amount_minor) for s in view.shares],
        created_at=expense.created_at,
        updated_at=expense.updated_at,
    )


def to_settlement_read(view: SettlementView) -> SettlementRead:
    settlement = view.settlement
    return SettlementRead(
        id=settlement.id,
        household_id=settlement.household_id,
        from_member_id=settlement.from_member_id,
        to_member_id=settlement.to_member_id,
        amount_minor=settlement.amount_minor,
        currency=settlement.currency,
        occurred_on=settlement.occurred_on,
        recorded_by_member_id=settlement.recorded_by_member_id,
        created_at=settlement.created_at,
        is_in_my_account=view.is_in_my_account,
        can_add_to_account=view.can_add_to_account,
    )


def to_balances_read(
    balances: list[MemberBalance], payments: list[CurrencyPayment]
) -> BalancesRead:
    return BalancesRead(
        balances=[
            BalanceRead(member_id=b.member_id, currency=b.currency, amount_minor=b.amount_minor)
            for b in balances
        ],
        suggestions=[
            PaymentSuggestion(
                from_member_id=p.payment.from_member_id,
                to_member_id=p.payment.to_member_id,
                currency=p.currency,
                amount_minor=p.payment.amount_minor,
            )
            for p in payments
        ],
    )
