import pytest

from app.domain.receipts import (
    FILE_NAME_MAX_LENGTH,
    ReceiptType,
    clean_file_name,
    declared_type_matches,
    detect_receipt_type,
)

RIFF_WEBP = b"RIFF\x24\x00\x00\x00WEBPVP8 "


@pytest.mark.parametrize(
    ("head", "expected"),
    [
        (b"\xff\xd8\xff\xe0\x00\x10JFIF", ReceiptType.JPEG),
        (b"\x89PNG\r\n\x1a\n\x00\x00", ReceiptType.PNG),
        (RIFF_WEBP, ReceiptType.WEBP),
        (b"%PDF-1.7\n", ReceiptType.PDF),
        (b"RIFF\x24\x00\x00\x00WAVEfmt ", None),  # RIFF, but not WebP
        (b"RIFF\x24\x00\x00\x00WEB", None),  # truncated
        (b"GIF89a\x01\x00", None),
        (b"MZ\x90\x00\x03\x00", None),
        (b"<html><script>", None),
        (b" %PDF-1.4", None),  # must start at the first byte
        (b"\x89PNG\r\n", None),  # truncated signature
        (b"", None),
    ],
)
def test_detects_the_type_from_the_first_bytes(head: bytes, expected: ReceiptType | None) -> None:
    assert detect_receipt_type(head) is expected


@pytest.mark.parametrize(
    ("declared", "matches"),
    [
        (None, True),
        ("", True),
        ("application/octet-stream", True),
        ("image/jpeg", True),
        ("IMAGE/JPEG; charset=binary", True),
        ("image/png", False),
        ("text/html", False),
    ],
)
def test_declared_type_must_agree_when_it_is_specific(declared: str | None, matches: bool) -> None:
    assert declared_type_matches(declared, ReceiptType.JPEG) is matches


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("lunch.jpg", "lunch.jpg"),
        ("  Market   fişi .PNG ", "Market fişi.PNG"),
        ("../../etc/passwd", "passwd.jpg"),
        ("C:\\Users\\ali\\scan.pdf", "scan.pdf"),
        ('a"b<c>d|e?.jpg', "abcde.jpg"),
        ("line\r\nbreak\x00.jpg", "linebreak.jpg"),
        ("evil\u202egpj.exe", "evilgpj.exe"),  # the right-to-left override is dropped
        ("", "receipt.jpg"),
        ("...", "receipt.jpg"),
        (".hidden", "hidden.jpg"),
        ("noextension", "noextension.jpg"),
        ("archive.tar.gz", "archive.tar.gz"),
        ("x." + "e" * 50, "x." + "e" * 50 + ".jpg"),
    ],
)
def test_cleans_file_names_for_display(raw: str, expected: str) -> None:
    assert clean_file_name(raw, ReceiptType.JPEG) == expected


def test_long_names_are_shortened_but_keep_their_extension() -> None:
    name = clean_file_name("a" * 500 + ".png", ReceiptType.PNG)

    assert len(name) == FILE_NAME_MAX_LENGTH
    assert name.endswith("a.png")


def test_a_missing_extension_follows_the_detected_type() -> None:
    assert clean_file_name("photo", ReceiptType.PDF) == "photo.pdf"
