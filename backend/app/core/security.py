"""Password hashing (argon2id) and session tokens."""

import hashlib
import secrets

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

# argon2-cffi's defaults follow the RFC 9106 recommendation for argon2id.
_hasher = PasswordHasher()

SESSION_TOKEN_BYTES = 32

# Verified against when an email is unknown, so a login attempt takes the same time whether or not
# the account exists (prevents discovering registered emails by timing).
_DUMMY_HASH = _hasher.hash(secrets.token_urlsafe(16))


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except (VerificationError, InvalidHashError):
        return False


def password_needs_rehash(password_hash: str) -> bool:
    """True when the hash was made with older parameters and should be upgraded on login."""
    return _hasher.check_needs_rehash(password_hash)


def burn_password_check(password: str) -> None:
    """Spend the same time as a real check, for logins with an unknown email."""
    verify_password(_DUMMY_HASH, password)


def generate_session_token() -> str:
    return secrets.token_urlsafe(SESSION_TOKEN_BYTES)


def hash_session_token(token: str) -> str:
    """SHA-256 hex digest. Tokens are random and long, so a fast hash is enough here."""
    return hashlib.sha256(token.encode()).hexdigest()
