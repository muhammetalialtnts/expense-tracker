import pytest

from app.domain.tags import tag_name_key


class TestTagNameKey:
    @pytest.mark.parametrize("name", ["Holiday", "holiday", "HOLIDAY", "  Holiday "])
    def test_case_and_outer_spaces_do_not_matter(self, name: str) -> None:
        assert tag_name_key(name) == "holiday"

    @pytest.mark.parametrize("name", ["Iş", "iş", "İş", "ış", "IŞ", "İŞ"])
    def test_turkish_dotted_and_dotless_i_are_one_letter(self, name: str) -> None:
        assert tag_name_key(name) == "iş"

    def test_composed_and_decomposed_letters_match(self) -> None:
        assert tag_name_key("Cafe\u0301") == tag_name_key("Caf\u00e9")

    def test_sharp_s_folds_like_ss(self) -> None:
        assert tag_name_key("Straße") == tag_name_key("STRASSE")

    def test_different_words_stay_different(self) -> None:
        assert tag_name_key("Work") != tag_name_key("Home")
