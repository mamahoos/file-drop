# ==========================================
#  APPLICATION CONFIGURATION
# ==========================================

from pydantic import Field

from app.config.base import BaseConfig


class AppConfigClass(BaseConfig):
    """Application-specific configuration."""

    base_url: str = Field(default="http://localhost:8000", alias="BASE_URL")
    upload_dir: str = Field(default="uploads", alias="UPLOAD_DIR")
    trust_proxy: bool = Field(default=True, alias="TRUST_PROXY")


AppConfig = AppConfigClass()  # type: ignore[call-arg]
__all__ = ("AppConfig", "AppConfigClass")
