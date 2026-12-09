from argon2 import PasswordHasher

from app.core.security import (
    generate_session_token,
    hash_password,
    hash_session_token,
    password_needs_rehash,
    verify_password,
)


def test_hash_password_uses_argon2id_and_verifies() -> None:
    password_hash = hash_password("s3cret pass")

    assert password_hash.startswith("$argon2id$")
    assert verify_password(password_hash, "s3cret pass")
    assert not verify_password(password_hash, "S3cret pass")


def test_same_password_gets_different_hashes() -> None:
    assert hash_password("same") != hash_password("same")


def test_verify_password_rejects_malformed_hash() -> None:
    assert not verify_password("not-a-hash", "anything")


def test_weaker_hash_needs_rehash() -> None:
    weak_hash = PasswordHasher(time_cost=1, memory_cost=8, parallelism=1).hash("pw")

    assert password_needs_rehash(weak_hash)
    assert not password_needs_rehash(hash_password("pw"))


def test_session_tokens_are_random_and_long() -> None:
    tokens = {generate_session_token() for _ in range(100)}

    assert len(tokens) == 100
    assert all(len(token) >= 43 for token in tokens)  # 32 bytes of base64url


def test_hash_session_token_is_sha256_hex() -> None:
    digest = hash_session_token("token")

    assert len(digest) == 64
    assert digest == hash_session_token("token")
    assert digest != hash_session_token("token2")
