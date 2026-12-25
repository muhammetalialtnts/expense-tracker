"""Amounts and dates for people to read, in texts that the server writes itself (emails).

In the app the frontend formats them. No I/O."""

from datetime import date

from app.domain.localization import Language
from app.domain.money import format_minor_units

_SYMBOLS = {"TRY": "₺", "USD": "$", "EUR": "€", "GBP": "£"}
_MONTHS = {
    Language.EN: (
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December",
    ),
    Language.TR: (
        "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
        "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
    ),
}  # fmt: skip


def display_money(amount_minor: int, currency: str, language: Language) -> str:
    """`₺1.234,50` in Turkish, `₺1,234.50` in English; `CHF 1,234.50` without a known symbol."""
    whole, _, decimals = format_minor_units(abs(amount_minor), currency).partition(".")
    grouped = f"{int(whole):,}"
    point = "."
    if language is Language.TR:
        grouped, point = grouped.replace(",", "."), ","
    number = f"{grouped}{point}{decimals}" if decimals else grouped
    sign = "-" if amount_minor < 0 else ""
    return f"{sign}{_SYMBOLS.get(currency, f'{currency} ')}{number}"


def display_month(day: date, language: Language) -> str:
    return f"{_MONTHS[language][day.month - 1]} {day.year}"


def display_date(day: date, language: Language) -> str:
    return f"{day.day} {display_month(day, language)}"
