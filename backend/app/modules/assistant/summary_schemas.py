from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.modules.assistant.schemas import AssistantLanguage
from app.modules.budgets.schemas import YearMonth

SUMMARY_MAX_SENTENCES = 6
SUMMARY_SENTENCE_MAX_LENGTH = 400


class MonthlySummaryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    month: YearMonth = Field(description="`YYYY-MM`. A month that has not begun is refused.")
    language: AssistantLanguage


class MonthlySummaryFilters(BaseModel):
    month: YearMonth
    language: AssistantLanguage


class MonthlySummaryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    month: YearMonth
    language: AssistantLanguage
    text: str
    created_at: datetime = Field(description="When it was written (again).")


class SummaryDraft(BaseModel):
    """What the model must return, checked like any outside input."""

    sentences: list[
        Annotated[
            str,
            StringConstraints(
                strip_whitespace=True, min_length=1, max_length=SUMMARY_SENTENCE_MAX_LENGTH
            ),
        ]
    ] = Field(min_length=1, max_length=SUMMARY_MAX_SENTENCES)
