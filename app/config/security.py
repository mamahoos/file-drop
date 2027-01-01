# ==========================================
#  SECURITY CONFIGURATION
# ==========================================

from pydantic import Field, field_validator
from pydantic_settings import SettingsConfigDict

from app.config.base import BaseConfig


class SecurityConfigClass(BaseConfig):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )
    secret_key: str = Field(
        default="change-me-in-production-use-secrets-token-hex-32",
        alias="SECRET_KEY",
    )
    algorithm: str = Field(default="HS256", alias="JWT_ALGORITHM")
    access_token_expire_minutes: int = Field(
        default=60, alias="ACCESS_TOKEN_EXPIRE_MINUTES"
    )
    bcrypt_rounds: int = Field(default=12, alias="BCRYPT_ROUNDS")

    @field_validator("algorithm")
    @classmethod
    def hs256_only(cls, value: str) -> str:
        if value != "HS256":
            raise ValueError("JWT algorithm must be HS256")
        return value


INSECURE_SECRET_MARKERS = ("change-me", "changeme", "CHANGE_ME")


def require_production_secret(secret: str, *, testing: bool) -> None:
    """Refuse placeholder or short JWT secrets outside tests."""
    if testing:
        return
    value = (secret or "").strip()
    if len(value) < 32:
        raise RuntimeError("SECRET_KEY must be at least 32 characters")
    lowered = value.lower()
    if any(marker.lower() in lowered for marker in INSECURE_SECRET_MARKERS):
        raise RuntimeError("SECRET_KEY is still a placeholder")


SecurityConfig = SecurityConfigClass()  # type: ignore[call-arg]
__all__ = (
    "SecurityConfig",
    "SecurityConfigClass",
    "require_production_secret",
)
