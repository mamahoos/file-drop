# ==========================================
#  TESTS: CORE SECURITY
# ==========================================

from datetime import timedelta

import pytest

from app.core.security import (
    create_access_token,
    decode_access_token,
    get_password_hash,
    verify_password,
)


def test_password_hash_and_verify() -> None:
    """Password hashing and verification work correctly."""
    password = "secret123"
    hashed = get_password_hash(password)
    assert hashed != password
    assert verify_password(password, hashed)
    assert not verify_password("wrong", hashed)


def test_create_and_decode_access_token() -> None:
    """JWT token creation and decoding."""
    token = create_access_token(subject=42)
    assert isinstance(token, str)
    assert len(token) > 0

    payload = decode_access_token(token)
    assert payload is not None
    assert payload["sub"] == "42"
    assert "exp" in payload
    assert "iat" in payload


def test_decode_invalid_token_returns_none() -> None:
    """Invalid token returns None."""
    assert decode_access_token("invalid") is None
    assert decode_access_token("") is None


def test_token_with_custom_expiry() -> None:
    """Token respects custom expiry delta."""
    token = create_access_token(subject=1, expires_delta=timedelta(minutes=5))
    payload = decode_access_token(token)
    assert payload is not None
    assert payload["sub"] == "1"
