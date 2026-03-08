# ==========================================
#  SECURITY CONFIGURATION
# ==========================================

from pydantic import Field

from app.config.base import BaseConfig


class SecurityConfigClass(BaseConfig):
    secret_key: str = Field(
        default="change-me-in-production-use-secrets-token-hex-32",
        alias="SECRET_KEY",
    )
    algorithm: str = Field(default="HS256", alias="JWT_ALGORITHM")
    access_token_expire_minutes: int = Field(
        default=60, alias="ACCESS_TOKEN_EXPIRE_MINUTES"
    )
    bcrypt_rounds: int = Field(default=12, alias="BCRYPT_ROUNDS")


SecurityConfig = SecurityConfigClass()  # type: ignore[call-arg]
__all__ = ("SecurityConfig", "SecurityConfigClass")
