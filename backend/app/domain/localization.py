"""Interface languages and names that exist in each of them. No I/O."""

from dataclasses import dataclass
from enum import StrEnum


class Language(StrEnum):
    EN = "en"
    TR = "tr"


@dataclass(frozen=True)
class LocalizedName:
    en: str
    tr: str

    def in_language(self, language: Language) -> str:
        return self.tr if language is Language.TR else self.en

    def all(self) -> tuple[str, ...]:
        return (self.en, self.tr)
