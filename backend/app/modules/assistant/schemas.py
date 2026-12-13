from enum import StrEnum
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

QUESTION_MAX_LENGTH = 500
HISTORY_TEXT_MAX_LENGTH = 4000
#: What the browser may send; the service uses only the newest `HISTORY_USED_MESSAGES`.
HISTORY_MAX_MESSAGES = 50
HISTORY_USED_MESSAGES = 10


class AssistantLanguage(StrEnum):
    EN = "en"
    TR = "tr"


class ChatRole(StrEnum):
    USER = "user"
    ASSISTANT = "assistant"


class ChatMessage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: ChatRole
    text: Annotated[str, StringConstraints(min_length=1, max_length=HISTORY_TEXT_MAX_LENGTH)]


class AssistantMessageCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    language: AssistantLanguage = Field(description="The language of the answer.")
    question: Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=1, max_length=QUESTION_MAX_LENGTH),
    ]
    history: list[ChatMessage] = Field(
        default_factory=list,
        max_length=HISTORY_MAX_MESSAGES,
        description="The conversation so far, oldest first. The server keeps nothing: only the "
        f"newest {HISTORY_USED_MESSAGES} messages are used.",
    )


class AssistantAnswer(BaseModel):
    answer: str
