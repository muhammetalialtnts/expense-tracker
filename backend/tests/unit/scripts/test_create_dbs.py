import pytest

from scripts.create_dbs import DatabaseTarget, parse_target, to_asyncpg_url


@pytest.mark.parametrize(
    ("url", "expected"),
    [
        ("postgresql+asyncpg://u:p@localhost/db", "postgresql://u:p@localhost/db"),
        ("postgres+psycopg://u:p@localhost/db", "postgresql://u:p@localhost/db"),
        ("postgresql://u:p@localhost/db", "postgresql://u:p@localhost/db"),
    ],
)
def test_to_asyncpg_url_strips_driver(url: str, expected: str) -> None:
    assert to_asyncpg_url(url) == expected


def test_parse_target_reads_user_password_and_database() -> None:
    target = parse_target("postgresql+asyncpg://expense:s%40cret@localhost:5432/expense_dev")

    assert target == DatabaseTarget(user="expense", password="s@cret", database="expense_dev")


@pytest.mark.parametrize(
    "url",
    [
        "postgresql://expense@localhost/expense_dev",  # no password
        "postgresql://Expense:pw@localhost/expense_dev",  # upper-case user
        "postgresql://expense:pw@localhost/expense-dev",  # hyphen in database
        "postgresql://expense:pw@localhost/",  # no database
        "postgresql://ex%22pense:pw@localhost/expense_dev",  # quote character
    ],
)
def test_parse_target_rejects_unsafe_or_incomplete_urls(url: str) -> None:
    with pytest.raises(ValueError, match=r"password|Invalid"):
        parse_target(url)
