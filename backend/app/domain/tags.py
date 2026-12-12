"""Tag names: the key that decides whether two names are "the same tag".

No I/O. The key is computed here and stored next to the name, so the application and the database
agree on what a duplicate is (the database cannot rely on its own locale-dependent `lower()`).
"""

import unicodedata

# Turkish has two letter pairs (I/ı and İ/i) that Python and Postgres lower-case differently from
# each other. People type either form, so all four count as one letter and "Iş", "iş", "İş" and
# "ış" are the same tag. The price: two different Turkish words that differ only in a dotted or
# dotless i collide, which is very rare in a tag name.
_TURKISH_I_VARIANTS = str.maketrans({"I": "i", "İ": "i", "ı": "i"})


def tag_name_key(name: str) -> str:
    """The case- and Turkish-i-insensitive form of a tag name, used for the uniqueness check."""
    composed = unicodedata.normalize("NFC", name.strip())
    return composed.translate(_TURKISH_I_VARIANTS).casefold()
