# ==========================================
#  CORE SECURITY: JWT & PASSWORD HASHING
# ==========================================

from datetime import UTC, datetime, timedelta

import jwt
from passlib.context import CryptContext

from app.config import SecurityConfig

pwd_context = CryptContext(
    schemes=["bcrypt"],
    deprecated="auto",
    bcrypt__rounds=SecurityConfig.bcrypt_rounds,
)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plain password against a hashed password."""
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    """Hash a password using bcrypt."""
    return pwd_context.hash(password)


def create_access_token(
    subject: str | int,
    expires_delta: timedelta | None = None,
) -> str:
    """Create a JWT access token."""
    if expires_delta is None:
        expires_delta = timedelta(
            minutes=SecurityConfig.access_token_expire_minutes
        )
    expire = datetime.now(UTC) + expires_delta
    to_encode = {
        "exp": expire,
        "sub": str(subject),
        "iat": datetime.now(UTC),
    }
    encoded_jwt = jwt.encode(
        to_encode,
        SecurityConfig.secret_key,
        algorithm=SecurityConfig.algorithm,
    )
    return encoded_jwt


def decode_access_token(token: str) -> dict | None:
    """Decode and validate a JWT token. Returns payload or None if invalid."""
    try:
        payload = jwt.decode(
            token,
            SecurityConfig.secret_key,
            algorithms=[SecurityConfig.algorithm],
        )
        return payload
    except jwt.PyJWTError:
        return None
