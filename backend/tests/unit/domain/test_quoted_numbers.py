import pytest

from app.domain.quoted_numbers import unknown_numbers

SOURCE = '{"total": "2880.25 TRY", "food": "450.00 TRY", "cost": "1200.50", "from": "2026-11-01"}'


@pytest.mark.parametrize(
    "text",
    [
        "2.880,25 TL",
        "2,880.25 TRY",
        "2880.25",
        "2 ay için 450 TL",
        "450,00 TL",
        "1.200,5 TL",
        "Kasım 2026, 13 gün, %45",
        "3.12.2027 ve 2027-01-05",
        "",
    ],
)
def test_numbers_from_the_source_are_fine_however_they_are_written(text: str) -> None:
    assert unknown_numbers(text, [SOURCE]) == []


@pytest.mark.parametrize(
    ("text", "wrong"),
    [
        ("Fark 2.880,75 TL", ["2.880,75"]),
        ("2.880 TL", ["2.880"]),
        ("28.802,50 TL ya da 450 TL", ["28.802,50"]),
        ("451 TL", ["451"]),
        ("4,5 TL", ["4,5"]),
    ],
)
def test_finds_numbers_the_source_does_not_have(text: str, wrong: list[str]) -> None:
    assert unknown_numbers(text, [SOURCE]) == wrong
