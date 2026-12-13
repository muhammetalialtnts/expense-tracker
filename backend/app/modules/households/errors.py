from http import HTTPStatus

from app.core.errors import AppError, ConflictError, NotFoundError


class HouseholdNotFoundError(NotFoundError):
    """Raised for a household that doesn't exist, that the user is not an active member of, and
    for any id that belongs to a different household, so nothing about other households leaks."""

    code = "HOUSEHOLD_NOT_FOUND"

    def __init__(self) -> None:
        super().__init__("Household not found")


class InviteNotFoundError(NotFoundError):
    """One error for an unknown, expired, used and revoked invite: a guesser learns nothing."""

    code = "INVITE_NOT_FOUND"

    def __init__(self) -> None:
        super().__init__("Invite not found")


class SharedExpenseNotFoundError(NotFoundError):
    code = "SHARED_EXPENSE_NOT_FOUND"

    def __init__(self) -> None:
        super().__init__("Shared expense not found")


class SplitNotFoundError(NotFoundError):
    code = "SPLIT_NOT_FOUND"

    def __init__(self) -> None:
        super().__init__("This transaction is not split with a household")


class SettlementNotFoundError(NotFoundError):
    code = "SETTLEMENT_NOT_FOUND"

    def __init__(self) -> None:
        super().__init__("Settlement not found")


class InvalidSplitError(AppError):
    """The split can't be saved: not an expense, unknown members, or shares that don't add up."""

    status_code = HTTPStatus.UNPROCESSABLE_ENTITY
    code = "INVALID_SPLIT"


class InvalidSettlementError(AppError):
    status_code = HTTPStatus.UNPROCESSABLE_ENTITY
    code = "INVALID_SETTLEMENT"


class NotYourSettlementError(AppError):
    """Only one of the two people involved can record a settlement, and only its recorder can
    delete it."""

    status_code = HTTPStatus.FORBIDDEN
    code = "SETTLEMENT_FORBIDDEN"


class SettlementLockedError(ConflictError):
    code = "SETTLEMENT_LOCKED"

    def __init__(self) -> None:
        super().__init__("This settlement involves someone who has left, so it can't be deleted")


class SettlementInAccountError(ConflictError):
    code = "SETTLEMENT_IN_ACCOUNT"

    def __init__(self) -> None:
        super().__init__(
            "The other person has this payment in their account; they have to delete it there first"
        )


class SettlementAlreadyAddedError(ConflictError):
    code = "SETTLEMENT_ALREADY_ADDED"

    def __init__(self) -> None:
        super().__init__("This payment is already in one of your accounts")


class SettlementMismatchError(ConflictError):
    code = "SETTLEMENT_MISMATCH"

    def __init__(self) -> None:
        super().__init__(
            "This belongs to a household payment, so its amount and currency can't change. Delete "
            "the payment in the household and record it again"
        )


class HouseholdFullError(ConflictError):
    code = "HOUSEHOLD_FULL"

    def __init__(self, limit: int) -> None:
        super().__init__(f"A household can have at most {limit} members")


class AlreadyMemberError(ConflictError):
    code = "ALREADY_MEMBER"

    def __init__(self) -> None:
        super().__init__("You are already a member of this household")


class TooManyHouseholdsError(ConflictError):
    code = "TOO_MANY_HOUSEHOLDS"

    def __init__(self, limit: int) -> None:
        super().__init__(f"You can be in at most {limit} households")


class TooManyInvitesError(ConflictError):
    code = "TOO_MANY_INVITES"

    def __init__(self, limit: int) -> None:
        super().__init__(f"At most {limit} invites can be open at once; revoke one first")


class BalanceNotZeroError(ConflictError):
    code = "BALANCE_NOT_ZERO"

    def __init__(self) -> None:
        super().__init__("You can only leave once you owe nothing and are owed nothing")


class SplitAmountMismatchError(ConflictError):
    code = "SPLIT_AMOUNT_MISMATCH"

    def __init__(self) -> None:
        super().__init__(
            "This expense is split with fixed shares that would no longer add up to the new "
            "amount. Remove the split, change the amount, then split it again"
        )


class SplitCurrencyMismatchError(ConflictError):
    code = "SPLIT_CURRENCY_MISMATCH"

    def __init__(self) -> None:
        super().__init__(
            "This expense is split in another currency. Remove the split before changing it"
        )


class SplitInOtherHouseholdError(ConflictError):
    code = "SPLIT_IN_OTHER_HOUSEHOLD"

    def __init__(self) -> None:
        super().__init__("This expense is already split with another household; remove that first")
