# ==========================================
#  BASE CONFIGURATION
# ==========================================

from pydantic_settings import BaseSettings, SettingsConfigDict


class BaseConfig(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


def is_testing() -> bool:
    """Check if running in test mode."""
    import os

    return os.getenv("TESTING", "").lower() in ("1", "true", "yes")


__all__ = ("BaseConfig", "is_testing")
