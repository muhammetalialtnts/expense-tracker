"""Which texts could answer a search: the nearest by meaning, and those with the same words."""

import math
from array import array
from collections.abc import Sequence

from app.domain.tags import tag_name_key

MAX_BY_MEANING = 20
MAX_BY_WORDS = 10
#: Shorter words ("ne", "the") are in everything.
MIN_WORD_LENGTH = 4


def pack(vector: Sequence[float]) -> bytes:
    return array("f", vector).tobytes()


def unpack(data: bytes) -> array[float]:
    vector = array("f")
    vector.frombytes(data)
    return vector


def nearest(query: Sequence[float], vectors: Sequence[Sequence[float]]) -> list[int]:
    """Positions of the most similar vectors, best first. All have length 1, so the dot product is
    the similarity. The scores lie close together, so this only makes a shortlist."""
    scores = [math.sumprod(query, vector) for vector in vectors]
    return sorted(range(len(scores)), key=lambda i: -scores[i])[:MAX_BY_MEANING]


def same_words(query: str, texts: Sequence[str]) -> list[int]:
    """Positions of the texts that share the most words with the query, best first. A word also
    matches as the beginning of one: "kulaklık" finds "kulaklığın" by its first letters."""
    words = {
        word[: max(MIN_WORD_LENGTH, len(word) - 2)]
        for word in tag_name_key(query).split()
        if len(word) >= MIN_WORD_LENGTH
    }
    counts = [sum(word in key for word in words) for key in map(tag_name_key, texts)]
    found = [position for position, count in enumerate(counts) if count]
    return sorted(found, key=lambda position: -counts[position])[:MAX_BY_WORDS]


def shortlist(
    query: str,
    vector: Sequence[float],
    texts: Sequence[str],
    vectors: Sequence[Sequence[float] | None],
) -> list[int]:
    """Candidates without repeats. A text without a vector can still be found by its words."""
    known = [position for position, item in enumerate(vectors) if item is not None]
    by_meaning = [known[i] for i in nearest(vector, [item for item in vectors if item is not None])]
    return list(dict.fromkeys([*same_words(query, texts), *by_meaning]))
