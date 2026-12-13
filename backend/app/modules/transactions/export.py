"""Transactions as CSV for spreadsheets (`GET /transactions/export.csv`).

One line per API transaction: a transfer is one line with both accounts. Amounts are positive
decimals in the currency's own precision; the direction is in `type`, as in the API, so the file
can be read back by the CSV import (T-054).
"""

import csv
import io
from collections.abc import Iterable, Iterator
from datetime import date

from app.domain.money import format_minor_units
from app.models import EntryType
from app.modules.transactions.repository import ExportRow

#: Lets Excel detect UTF-8, so accented and Turkish letters in names display correctly.
UTF8_BOM = "\ufeff"
#: Rows per streamed chunk: large enough to keep writes efficient, small enough to start fast.
ROWS_PER_CHUNK = 500
#: A spreadsheet treats a cell starting with one of these as a formula (CSV injection).
_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")
CATEGORY_SEPARATOR = " > "
TAG_SEPARATOR = "; "

HEADER = (
    "date",
    "type",
    "amount",
    "currency",
    "account",
    "to_account",
    "category",
    "payee",
    "note",
    "tags",
)

_TYPE_LABELS = {
    EntryType.EXPENSE: "expense",
    EntryType.INCOME: "income",
    EntryType.TRANSFER_OUT: "transfer",
    EntryType.REPAYMENT: "repayment",
}


def safe_text(value: str | None) -> str:
    """Text a spreadsheet shows as typed: formula-like values get a leading apostrophe."""
    if not value:
        return ""
    return f"'{value}" if value.startswith(_FORMULA_PREFIXES) else value


def category_label(row: ExportRow) -> str | None:
    if row.category_name is None:
        return None
    if row.parent_category_name is None:
        return row.category_name
    return f"{row.parent_category_name}{CATEGORY_SEPARATOR}{row.category_name}"


def to_csv_fields(row: ExportRow) -> list[str]:
    entry = row.entry
    return [
        entry.occurred_on.isoformat(),
        _TYPE_LABELS[entry.type],
        format_minor_units(entry.amount_minor, entry.currency),
        entry.currency,
        safe_text(row.account_name),
        safe_text(row.to_account_name),
        safe_text(category_label(row)),
        safe_text(entry.payee),
        safe_text(entry.note),
        safe_text(TAG_SEPARATOR.join(row.tag_names)),
    ]


def _render(lines: Iterable[Iterable[str]]) -> str:
    buffer = io.StringIO()
    csv.writer(buffer, lineterminator="\r\n").writerows(lines)
    return buffer.getvalue()


def iter_csv(rows: list[ExportRow]) -> Iterator[str]:
    """The file in chunks: BOM and header first, then `ROWS_PER_CHUNK` rows at a time."""
    yield UTF8_BOM + _render([HEADER])
    for start in range(0, len(rows), ROWS_PER_CHUNK):
        yield _render(to_csv_fields(row) for row in rows[start : start + ROWS_PER_CHUNK])


def export_filename(today: date, date_from: date | None, date_to: date | None) -> str:
    """`transactions_2026-01-01_2026-01-31.csv`, or the export date when the range is open."""
    if date_from is not None and date_to is not None:
        return f"transactions_{date_from.isoformat()}_{date_to.isoformat()}.csv"
    return f"transactions_{today.isoformat()}.csv"
