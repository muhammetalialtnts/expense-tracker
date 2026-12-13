from app.modules.semantic_search.ranking import pack, same_words, shortlist, unpack


def test_a_vector_survives_storing() -> None:
    assert list(unpack(pack([0.5, -0.25, 0.0]))) == [0.5, -0.25, 0.0]


def test_words_match_without_case_dotted_i_or_endings() -> None:
    texts = ["BLUETOOTH KULAKLIK", "Ekmek", "kulaklığın kılıfı"]

    assert same_words("Kulaklık nerede", texts) == [0, 2]
    assert same_words("bu ne", texts) == []


def test_the_shortlist_has_the_nearest_first_and_no_repeats() -> None:
    vectors = [[0.0, 1.0], [1.0, 0.0], None]

    assert shortlist("something", [1.0, 0.0], ["a", "b", "c"], vectors) == [1, 0]
    assert shortlist("coffee", [1.0, 0.0], ["coffee", "b", "coffee cup"], vectors) == [0, 2, 1]
