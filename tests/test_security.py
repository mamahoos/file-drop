# ==========================================
#  TESTS: CORE SECURITY
# ==========================================

import base64
import json
from datetime import timedelta

import pytest
from pydantic import ValidationError

from app.config.security import SecurityConfigClass, require_production_secret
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


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def test_decode_rejects_unsigned_alg_none() -> None:
    header = _b64url(json.dumps({"alg": "none", "typ": "JWT"}).encode())
    payload = _b64url(json.dumps({"sub": "1"}).encode())
    assert decode_access_token(f"{header}.{payload}.") is None


def test_jwt_algorithm_must_be_hs256() -> None:
    with pytest.raises(ValidationError):
        SecurityConfigClass(algorithm="none")
    with pytest.raises(ValidationError):
        SecurityConfigClass(JWT_ALGORITHM="none")
    with pytest.raises(ValidationError):
        SecurityConfigClass(algorithm="HS512")


def test_bcrypt_rounds_floor_is_12() -> None:
    with pytest.raises(ValidationError):
        SecurityConfigClass(BCRYPT_ROUNDS=4)
    with pytest.raises(ValidationError):
        SecurityConfigClass(bcrypt_rounds=10)
    assert SecurityConfigClass().bcrypt_rounds >= 12


def test_token_with_custom_expiry() -> None:
    """Token respects custom expiry delta."""
    token = create_access_token(subject=1, expires_delta=timedelta(minutes=5))
    payload = decode_access_token(token)
    assert payload is not None
    assert payload["sub"] == "1"


def test_require_production_secret_skips_when_testing() -> None:
    require_production_secret(
        "change-me-in-production-use-secrets-token-hex-32", testing=True
    )


def test_require_production_secret_rejects_placeholders() -> None:
    with pytest.raises(RuntimeError):
        require_production_secret(
            "change-me-in-production-use-secrets-token-hex-32", testing=False
        )
    with pytest.raises(RuntimeError):
        require_production_secret("CHANGE_ME_USE_openssl_rand_hex_32", testing=False)
    with pytest.raises(RuntimeError):
        require_production_secret("short", testing=False)
    require_production_secret("a" * 32, testing=False)
