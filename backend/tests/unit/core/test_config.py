import pytest
from pydantic import ValidationError

from app.core.config import Environment, Settings


def test_defaults_are_development() -> None:
    settings = Settings()

    assert settings.environment is Environment.DEVELOPMENT
    assert not settings.is_production


def test_reads_values_from_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("FRONTEND_ORIGIN", "https://app.example.com")

    settings = Settings()

    assert settings.is_production
    assert settings.cors_origins == ["https://app.example.com"]


@pytest.mark.parametrize(
    ("name", "value"),
    [
        ("ENVIRONMENT", "staging"),
        ("LOG_LEVEL", "LOUD"),
        ("FRONTEND_ORIGIN", "not a url"),
    ],
)
def test_invalid_values_fail_fast(monkeypatch: pytest.MonkeyPatch, name: str, value: str) -> None:
    monkeypatch.setenv(name, value)

    with pytest.raises(ValidationError):
        Settings()
