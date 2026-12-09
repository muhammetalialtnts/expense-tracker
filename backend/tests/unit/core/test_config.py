import pytest
from pydantic import ValidationError

from app.core.config import Environment, Settings

DATABASE_URL = "postgresql+asyncpg://expense:pw@localhost:5432/expense_dev"


def load_settings() -> Settings:
    # Ignore backend/.env so these tests only see what they set themselves.
    return Settings(_env_file=None)  # type: ignore[call-arg]


@pytest.fixture(autouse=True)
def _clean_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    for name in ("ENVIRONMENT", "LOG_LEVEL", "FRONTEND_ORIGIN", "TEST_DATABASE_URL"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("DATABASE_URL", DATABASE_URL)


def test_defaults_are_development() -> None:
    settings = load_settings()

    assert settings.environment is Environment.DEVELOPMENT
    assert not settings.is_production
    assert settings.test_database_url is None


def test_reads_values_from_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("FRONTEND_ORIGIN", "https://app.example.com")

    settings = load_settings()

    assert settings.is_production
    assert settings.cors_origins == ["https://app.example.com"]
    assert str(settings.database_url) == DATABASE_URL


def test_database_url_is_required(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("DATABASE_URL")

    with pytest.raises(ValidationError, match="database_url"):
        load_settings()


@pytest.mark.parametrize(
    ("name", "value"),
    [
        ("ENVIRONMENT", "staging"),
        ("LOG_LEVEL", "LOUD"),
        ("FRONTEND_ORIGIN", "not a url"),
        ("DATABASE_URL", "mysql://user:pw@localhost/db"),
    ],
)
def test_invalid_values_fail_fast(monkeypatch: pytest.MonkeyPatch, name: str, value: str) -> None:
    monkeypatch.setenv(name, value)

    with pytest.raises(ValidationError):
        load_settings()
