"""Suggestions for the transaction form from a receipt or a sentence. Nothing is saved except the
reading of a receipt, which only makes reading the same picture again free."""

import hashlib
import json
import uuid
from dataclasses import dataclass
from datetime import date
from typing import cast

from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.domain.dates import parse_timezone, today_in
from app.domain.entry_suggestion import (
    Choice,
    EntrySuggestionData,
    RawEntry,
    SuggestedType,
    build_suggestion,
)
from app.domain.localization import Language
from app.domain.receipts import ReceiptType
from app.models import CategoryKind, User
from app.models.receipt_reading import RECEIPT_TEXT_MAX_LENGTH
from app.modules.ai.access import AiAccess
from app.modules.ai.client import InlineFile, UserMessage
from app.modules.ai.errors import AiFailedError
from app.modules.entry_suggestions import prompts, repository
from app.modules.entry_suggestions.errors import NotAnEntryError, NotAReceiptError
from app.modules.entry_suggestions.schemas import EntrySuggestionRead
from app.modules.receipts.service import check_receipt_file

_RECEIPT_REQUEST = "Read this receipt."


class _ModelAnswer(BaseModel):
    """The model's JSON. Whether it is a JSON object is checked here; each value is checked by
    `build_suggestion`."""

    model_config = ConfigDict(extra="ignore", populate_by_name=True)

    is_receipt: bool = False
    is_entry: bool = False
    text: str = ""
    entry_type: object = Field(None, alias="type")
    amount: object = None
    currency: object = None
    occurred_on: object = Field(None, alias="date")
    payee: object = None
    note: object = None
    category: object = None
    account: object = None

    def to_raw_entry(self) -> RawEntry:
        return RawEntry(
            entry_type=self.entry_type,
            amount=self.amount,
            currency=self.currency,
            occurred_on=self.occurred_on,
            payee=self.payee,
            note=self.note,
            category=self.category,
            account=self.account,
        )


@dataclass(frozen=True)
class _Context:
    today: date
    default_currency: str
    categories: list[Choice]
    accounts: list[Choice]
    account_lines: list[str]


def _parse_answer(raw: object) -> _ModelAnswer:
    try:
        return _ModelAnswer.model_validate(raw)
    except ValidationError as exc:
        raise AiFailedError from exc


def _parse_reply(text: str) -> tuple[_ModelAnswer, dict[str, object]]:
    try:
        # Postgres can store NUL characters neither in text nor in JSON.
        raw = json.loads(text.replace("\\u0000", ""))
    except ValueError as exc:
        raise AiFailedError from exc
    answer = _parse_answer(raw)
    return answer, cast(dict[str, object], raw)


def _category_labels(
    categories: list[tuple[uuid.UUID, str, uuid.UUID | None, CategoryKind]],
) -> list[Choice]:
    """ "Food" or "Food > Groceries" for a subcategory."""
    names = {category_id: name for category_id, name, _, _ in categories}
    return [
        Choice(
            id=category_id,
            label=name if parent_id not in names else f"{names[parent_id]} > {name}",
            kind=SuggestedType(kind.value),
        )
        for category_id, name, parent_id, kind in categories
    ]


async def _load_context(session: AsyncSession, user: User, clock: Clock) -> _Context:
    categories = await repository.list_categories(session, user.id)
    accounts = await repository.list_active_accounts(session, user.id)
    return _Context(
        today=today_in(parse_timezone(user.timezone), clock.now()),
        default_currency=user.default_currency,
        categories=_category_labels([(c.id, c.name, c.parent_id, c.kind) for c in categories]),
        accounts=[Choice(id=a.id, label=a.name) for a in accounts],
        account_lines=[f"- {a.name} [{a.currency}]" for a in accounts],
    )


def _to_read(answer: _ModelAnswer, context: _Context) -> EntrySuggestionRead:
    data: EntrySuggestionData = build_suggestion(
        answer.to_raw_entry(),
        today=context.today,
        default_currency=context.default_currency,
        categories=context.categories,
        accounts=context.accounts,
    )
    return EntrySuggestionRead(
        type=data.type,
        amount_minor=data.amount_minor,
        currency=data.currency,
        occurred_on=data.occurred_on,
        payee=data.payee,
        note=data.note,
        category_id=data.category_id,
        account_id=data.account_id,
    )


async def suggest_from_receipt(
    session: AsyncSession,
    user: User,
    clock: Clock,
    access: AiAccess,
    *,
    content: bytes,
    declared_content_type: str | None,
    language: Language,
) -> EntrySuggestionRead:
    """Reads a receipt. The same picture read before is answered from the stored reading, without
    asking the model again and without counting a use."""
    media_type = check_receipt_file(content, declared_content_type)
    return await read_receipt(
        session, user, clock, access, content=content, media_type=media_type, language=language
    )


async def read_receipt(
    session: AsyncSession,
    user: User,
    clock: Clock,
    access: AiAccess,
    *,
    content: bytes,
    media_type: ReceiptType,
    language: Language,
) -> EntrySuggestionRead:
    """Like `suggest_from_receipt`, for a file whose type is already known."""
    context = await _load_context(session, user, clock)
    digest = hashlib.sha256(content).hexdigest()
    stored = await repository.get_reading(session, user.id, digest)
    if stored is not None:
        known = _parse_answer(stored.suggestion)
        if not known.is_receipt:
            raise NotAReceiptError
        return _to_read(known, context)

    client = await access.begin()
    instructions = prompts.receipt_instructions(
        language,
        prompts.describe_context(
            today=context.today,
            default_currency=context.default_currency,
            categories=context.categories,
            account_lines=context.account_lines,
            kinds=[SuggestedType.EXPENSE],
        ),
    )
    reply = await client.generate(
        instructions=instructions,
        messages=[UserMessage(_RECEIPT_REQUEST, files=(InlineFile(media_type.value, content),))],
        response_schema=prompts.RECEIPT_ANSWER_SCHEMA,
    )
    answer, raw = _parse_reply(reply.text)
    if not answer.is_receipt:
        raise NotAReceiptError
    raw.pop("text", None)
    await repository.save_reading(
        session,
        user.id,
        digest,
        text=answer.text[:RECEIPT_TEXT_MAX_LENGTH],
        suggestion={**raw, "is_receipt": True},
    )
    return _to_read(answer, context)


async def suggest_from_text(
    session: AsyncSession,
    user: User,
    clock: Clock,
    access: AiAccess,
    *,
    text: str,
    language: Language,
) -> EntrySuggestionRead:
    context = await _load_context(session, user, clock)
    client = await access.begin()
    instructions = prompts.text_instructions(
        language,
        prompts.describe_context(
            today=context.today,
            default_currency=context.default_currency,
            categories=context.categories,
            account_lines=context.account_lines,
            kinds=list(SuggestedType),
        ),
    )
    reply = await client.generate(
        instructions=instructions,
        messages=[UserMessage(text)],
        response_schema=prompts.TEXT_ANSWER_SCHEMA,
    )
    answer, _ = _parse_reply(reply.text)
    if not answer.is_entry:
        raise NotAnEntryError
    return _to_read(answer, context)
