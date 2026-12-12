"""Finds numbers in a text that its sources don't contain.

A language model is told to copy amounts exactly, but now and then it gets a digit wrong. Comparing
digits catches that, however the amount is written: 1234.50, 1,234.50 and 1.234,50 are the same.
"""

import re
from collections.abc import Iterable

_DATE = re.compile(r"\b(?:\d{1,2}[./-]\d{1,2}[./-]\d{4}|\d{4}-\d{2}-\d{2})\b")
_NUMBER = re.compile(r"\d+(?:[.,\u00a0\u202f\u2019]\d+)*")
_DECIMALS = re.compile(r"[.,](\d{1,2})$")
#: Shorter whole numbers are counts, days and percentages: too many innocent ones to check.
MIN_CHECKED_DIGITS = 3


def _digits(number: str) -> str:
    return re.sub(r"\D", "", number)


def _value(number: str) -> str:
    """One spelling for every way to write a number; decimals that are zero don't count."""
    decimals = _DECIMALS.search(number)
    if decimals is None:
        return _digits(number)
    fraction = decimals[1].rstrip("0")
    return _digits(number[: decimals.start()]) + (f".{fraction}" if fraction else "")


def unknown_numbers(text: str, sources: Iterable[str]) -> list[str]:
    """The amounts in `text` that appear in none of the `sources`, as they are written there."""
    known = {_value(number) for source in sources for number in _NUMBER.findall(source)}
    return [
        number
        for number in _NUMBER.findall(_DATE.sub(" ", text))
        if (len(_digits(number)) >= MIN_CHECKED_DIGITS or _DECIMALS.search(number))
        and _value(number) not in known
    ]
