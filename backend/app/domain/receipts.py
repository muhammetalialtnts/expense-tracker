"""Rules for receipt files: which types are allowed, how a type is recognised, how names are shown.

Pure functions, no I/O. The type always comes from the file's first bytes, never from its name or
from what the client says it is.
"""

import re
import unicodedata
from enum import StrEnum

MAX_RECEIPT_BYTES = 10 * 1024 * 1024
MAX_RECEIPTS_PER_TRANSACTION = 5
FILE_NAME_MAX_LENGTH = 100
#: Enough to recognise every supported type.
SNIFF_BYTES = 12


class ReceiptType(StrEnum):
    JPEG = "image/jpeg"
    PNG = "image/png"
    WEBP = "image/webp"
    PDF = "application/pdf"


_EXTENSIONS = {
    ReceiptType.JPEG: ".jpg",
    ReceiptType.PNG: ".png",
    ReceiptType.WEBP: ".webp",
    ReceiptType.PDF: ".pdf",
}

_JPEG_START = b"\xff\xd8\xff"
_PNG_START = b"\x89PNG\r\n\x1a\n"
_PDF_START = b"%PDF-"
_RIFF = b"RIFF"
_WEBP_MARK = b"WEBP"
_RIFF_SIZE_FIELD = 4

DEFAULT_FILE_STEM = "receipt"
_FORBIDDEN_NAME_CHARACTERS = set('"\\/:*?<>|')
_SEPARATORS = re.compile(r"[\\/]")
_WHITESPACE = re.compile(r"\s+")
EXTENSION_MAX_LENGTH = 10


def detect_receipt_type(head: bytes) -> ReceiptType | None:
    """The type of a file from its first bytes, or `None` if it is not a supported one."""
    if head.startswith(_JPEG_START):
        return ReceiptType.JPEG
    if head.startswith(_PNG_START):
        return ReceiptType.PNG
    if head.startswith(_PDF_START):
        return ReceiptType.PDF
    riff_end = len(_RIFF) + _RIFF_SIZE_FIELD
    if head.startswith(_RIFF) and head[riff_end : riff_end + len(_WEBP_MARK)] == _WEBP_MARK:
        return ReceiptType.WEBP
    return None


def declared_type_matches(declared: str | None, detected: ReceiptType) -> bool:
    """Whether the client's `Content-Type` agrees with the detected type.

    A missing or generic type is fine (some browsers send nothing for a file they don't know)."""
    if declared is None:
        return True
    media_type = declared.split(";", 1)[0].strip().lower()
    return media_type in {"", "application/octet-stream", detected.value}


def clean_file_name(raw: str, detected: ReceiptType) -> str:
    """A name that is safe to show and to put in a download header.

    Keeps only the last path segment, drops control, invisible and direction-changing characters
    and the characters that are special in file names or headers, and shortens long names while
    keeping the extension."""
    last_segment = _SEPARATORS.split(unicodedata.normalize("NFC", raw))[-1]
    kept = "".join(
        character
        for character in last_segment
        if character not in _FORBIDDEN_NAME_CHARACTERS
        and not unicodedata.category(character).startswith("C")
    )
    name = _WHITESPACE.sub(" ", kept).strip(" .")
    stem, dot, extension = name.rpartition(".")
    if not dot or not stem or len(extension) > EXTENSION_MAX_LENGTH:
        stem, extension = name, ""
    if not stem:
        stem = DEFAULT_FILE_STEM
    if not extension:
        extension = _EXTENSIONS[detected].lstrip(".")
    suffix = f".{extension}"
    return stem[: FILE_NAME_MAX_LENGTH - len(suffix)].rstrip(" .") + suffix
