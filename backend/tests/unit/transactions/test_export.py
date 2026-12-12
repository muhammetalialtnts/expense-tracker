"""CSV formatting of exported transactions (no database: rows are built in memory)."""

import csv
import io
from datetime import date

import pytest

from app.models import EntryType, Transaction
from app.modules.transactions.export import (
    HEADER,
    ROWS_PER_CHUNK,
    UTF8_BOM,
    export_filename,
    iter_csv,
    safe_text,
    to_csv_fields,
)
from app.modules.transactions.repository import ExportRow


def make_row(
    *,
    entry_type: EntryType = EntryType.EXPENSE,
    amount_minor: int = 1250,
    currency: str = "USD",
    payee: str | None = "Bakery",
    note: str | None = None,
    to_account: str | None = None,
    category: str | None = "Food",
    parent: str | None = None,
    tags: tuple[str, ...] = (),
) -> ExportRow:
    entry = Transaction(
        type=entry_type,
        amount_minor=amount_minor,
        currency=currency,
        occurred_on=date(2026, 1, 5),
        payee=payee,
        note=note,
    )
    return ExportRow(entry, "Wallet", to_account, category, parent, tags)


def parse(chunks: list[str]) -> list[list[str]]:
    text = "".join(chunks)
    assert text.startswith(UTF8_BOM)
    return list(csv.reader(io.StringIO(text.removeprefix(UTF8_BOM))))


class TestFields:
    def test_expense(self) -> None:
        assert to_csv_fields(make_row(note="Croissants")) == [
            "2026-01-05",
            "expense",
            "12.50",
            "USD",
            "Wallet",
            "",
            "Food",
            "Bakery",
            "Croissants",
            "",
        ]

    def test_transfer_has_both_accounts_and_no_category(self) -> None:
        row = make_row(
            entry_type=EntryType.TRANSFER_OUT, to_account="Bank", category=None, payee=None
        )

        fields = to_csv_fields(row)

        assert fields[1] == "transfer"
        assert (fields[4], fields[5], fields[6]) == ("Wallet", "Bank", "")

    def test_subcategory_is_shown_under_its_parent(self) -> None:
        fields = to_csv_fields(make_row(category="Groceries", parent="Food"))

        assert fields[6] == "Food > Groceries"

    def test_tags_are_joined_into_one_cell(self) -> None:
        assert to_csv_fields(make_row(tags=("Holiday", "Work")))[9] == "Holiday; Work"

    def test_a_formula_like_first_tag_is_neutralised(self) -> None:
        assert to_csv_fields(make_row(tags=("=1+1", "Work")))[9] == "'=1+1; Work"

    @pytest.mark.parametrize(
        ("amount_minor", "currency", "expected"),
        [(1250, "USD", "12.50"), (5, "EUR", "0.05"), (1500, "JPY", "1500"), (1234, "KWD", "1.234")],
    )
    def test_amount_uses_the_currency_precision(
        self, amount_minor: int, currency: str, expected: str
    ) -> None:
        assert to_csv_fields(make_row(amount_minor=amount_minor, currency=currency))[2] == expected


class TestSafeText:
    @pytest.mark.parametrize(
        ("value", "expected"),
        [
            (None, ""),
            ("", ""),
            ("Bakery", "Bakery"),
            ("=HYPERLINK(1)", "'=HYPERLINK(1)"),
            ("+1", "'+1"),
            ("-5", "'-5"),
            ("@SUM(A1)", "'@SUM(A1)"),
            ("\tx", "'\tx"),
            ("a=b", "a=b"),
        ],
    )
    def test_formula_like_text_is_neutralised(self, value: str | None, expected: str) -> None:
        assert safe_text(value) == expected


class TestIterCsv:
    def test_empty_export_is_just_the_header(self) -> None:
        assert parse(list(iter_csv([]))) == [list(HEADER)]

    def test_quotes_commas_newlines_and_unicode(self) -> None:
        row = make_row(payee='Café "Ali", İstanbul', note="line one\nline two")

        lines = parse(list(iter_csv([row])))

        assert lines[1][7] == 'Café "Ali", İstanbul'
        assert lines[1][8] == "line one\nline two"

    def test_rows_are_streamed_in_chunks(self) -> None:
        rows = [make_row() for _ in range(ROWS_PER_CHUNK + 1)]

        chunks = list(iter_csv(rows))

        assert len(chunks) == 3  # header, a full chunk, the last row
        assert len(parse(chunks)) == ROWS_PER_CHUNK + 2


class TestFilename:
    def test_a_full_range_names_the_file(self) -> None:
        name = export_filename(date(2026, 2, 1), date(2026, 1, 1), date(2026, 1, 31))

        assert name == "transactions_2026-01-01_2026-01-31.csv"

    @pytest.mark.parametrize(
        ("date_from", "date_to"), [(None, None), (date(2026, 1, 1), None), (None, date(2026, 1, 1))]
    )
    def test_an_open_range_uses_today(self, date_from: date | None, date_to: date | None) -> None:
        assert (
            export_filename(date(2026, 2, 1), date_from, date_to) == "transactions_2026-02-01.csv"
        )
