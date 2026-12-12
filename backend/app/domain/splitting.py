"""Splitting an expense between people, and working out who pays whom. Pure functions, no I/O.

Amounts are integer minor units. Every function here keeps the totals exact: nothing is created
or lost by rounding.
"""

import uuid
from collections.abc import Mapping, Sequence
from dataclasses import dataclass


class InvalidSplitError(ValueError):
    """The shares cannot be a split of the amount."""


def split_equally(amount_minor: int, member_ids: Sequence[uuid.UUID]) -> dict[uuid.UUID, int]:
    """Divide `amount_minor` between the members as evenly as whole minor units allow.

    Everyone gets `amount // n`. The `amount % n` leftover minor units go one each to the members
    with the smallest ids (UUIDs compared as numbers), so the result never depends on the order
    the members are passed in and the same people always get the same answer.
    """
    if amount_minor <= 0:
        raise InvalidSplitError("The amount must be positive")
    if not member_ids:
        raise InvalidSplitError("A split needs at least one member")
    if len(set(member_ids)) != len(member_ids):
        raise InvalidSplitError("A member can only appear once")

    base, leftover = divmod(amount_minor, len(member_ids))
    ordered = sorted(member_ids)
    return {
        member_id: base + (1 if position < leftover else 0)
        for position, member_id in enumerate(ordered)
    }


def check_exact_split(amount_minor: int, shares: Mapping[uuid.UUID, int]) -> None:
    """Raise `InvalidSplitError` unless the shares are non-negative and add up to the amount."""
    if not shares:
        raise InvalidSplitError("A split needs at least one member")
    if any(share < 0 for share in shares.values()):
        raise InvalidSplitError("A share cannot be negative")
    total = sum(shares.values())
    if total != amount_minor:
        raise InvalidSplitError(f"The shares add up to {total}, but the amount is {amount_minor}")


@dataclass(frozen=True)
class Payment:
    """A suggested payment from one member to another, in one currency."""

    from_member_id: uuid.UUID
    to_member_id: uuid.UUID
    amount_minor: int


def suggest_payments(balances: Mapping[uuid.UUID, int]) -> list[Payment]:
    """A short list of payments that brings every balance to zero (one currency only).

    A positive balance means the member is owed money, a negative one that they owe. Walking down
    the debtors and the creditors (biggest first), each payment settles one of the two completely,
    so there are at most `members - 1` payments. Ties are broken by member id so the answer is
    stable.
    """
    if sum(balances.values()) != 0:
        raise InvalidSplitError("Balances must add up to zero")

    creditors = sorted(
        ((member_id, amount) for member_id, amount in balances.items() if amount > 0),
        key=lambda item: (-item[1], item[0]),
    )
    debtors = sorted(
        ((member_id, -amount) for member_id, amount in balances.items() if amount < 0),
        key=lambda item: (-item[1], item[0]),
    )

    payments: list[Payment] = []
    creditor_index = debtor_index = 0
    owed = [amount for _, amount in creditors]
    owing = [amount for _, amount in debtors]
    while creditor_index < len(creditors) and debtor_index < len(debtors):
        amount = min(owed[creditor_index], owing[debtor_index])
        payments.append(
            Payment(
                from_member_id=debtors[debtor_index][0],
                to_member_id=creditors[creditor_index][0],
                amount_minor=amount,
            )
        )
        owed[creditor_index] -= amount
        owing[debtor_index] -= amount
        if owed[creditor_index] == 0:
            creditor_index += 1
        if owing[debtor_index] == 0:
            debtor_index += 1
    return payments
