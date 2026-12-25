"""ORM models. Import every model module here so Alembic autogenerate sees all tables."""

from app.models.account import Account, AccountType
from app.models.ai_usage import AiUsage
from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.budget import Budget
from app.models.category import Category, CategoryKind
from app.models.email_settings import EmailSettings
from app.models.exchange_rate import ExchangeRate
from app.models.household import Household, HouseholdInvite, HouseholdMember
from app.models.monthly_summary import MonthlySummary
from app.models.notification import Notification, NotificationKind
from app.models.rate_limit_window import RateLimitWindow
from app.models.receipt import Receipt
from app.models.receipt_reading import ReceiptReading
from app.models.recurring_payment import RecurringPayment, RecurringStatus, RecurringType
from app.models.repeating_budget import RepeatingBudget
from app.models.savings_goal import SavingsGoal, SavingsGoalEntry
from app.models.search_document import SearchDocument
from app.models.shared_expense import (
    HouseholdSettlement,
    SharedExpense,
    SharedExpenseShare,
    SplitMode,
)
from app.models.tag import Tag, TransactionTag
from app.models.tracked_product import TrackedProduct
from app.models.transaction import EntryType, Transaction
from app.models.user import User
from app.models.user_session import UserSession

__all__ = [
    "Account",
    "AccountType",
    "AiUsage",
    "Base",
    "Budget",
    "Category",
    "CategoryKind",
    "EmailSettings",
    "EntryType",
    "ExchangeRate",
    "Household",
    "HouseholdInvite",
    "HouseholdMember",
    "HouseholdSettlement",
    "MonthlySummary",
    "Notification",
    "NotificationKind",
    "RateLimitWindow",
    "Receipt",
    "ReceiptReading",
    "RecurringPayment",
    "RecurringStatus",
    "RecurringType",
    "RepeatingBudget",
    "SavingsGoal",
    "SavingsGoalEntry",
    "SearchDocument",
    "SharedExpense",
    "SharedExpenseShare",
    "SplitMode",
    "Tag",
    "TimestampMixin",
    "TrackedProduct",
    "Transaction",
    "TransactionTag",
    "UUIDPrimaryKeyMixin",
    "User",
    "UserSession",
]
