from pydantic import Field

from app.config.base import BaseConfig
from app.config.security import is_placeholder_secret


class StorageConfigClass(BaseConfig):
    backend: str = Field(default="local", alias="STORAGE_BACKEND")
    s3_endpoint: str = Field(default="http://garage:3900", alias="S3_ENDPOINT")
    s3_region: str = Field(default="garage", alias="S3_REGION")
    s3_bucket: str = Field(default="fus-uploads", alias="S3_BUCKET")
    s3_access_key: str = Field(default="", alias="S3_ACCESS_KEY")
    s3_secret_key: str = Field(default="", alias="S3_SECRET_KEY")
    garage_admin_url: str = Field(default="", alias="GARAGE_ADMIN_URL")
    garage_admin_token: str = Field(default="", alias="GARAGE_ADMIN_TOKEN")
    bootstrap_username: str | None = Field(default=None, alias="BOOTSTRAP_USERNAME")
    bootstrap_password: str | None = Field(default=None, alias="BOOTSTRAP_PASSWORD")
    default_mime_allowlist: str = Field(
        default="image/*,application/pdf,text/plain,application/zip,video/mp4",
        alias="DEFAULT_MIME_ALLOWLIST",
    )


StorageConfig = StorageConfigClass()  # type: ignore[call-arg]

EXAMPLE_S3_KEYS = frozenset(
    {
        "gk1234567890abcdef12",
        "replace-with-secret-access-key-min-32-chars",
    }
)


def require_s3_credentials(
    backend: str,
    access_key: str,
    secret_key: str,
    *,
    testing: bool,
) -> None:
    if testing or backend.lower() != "s3":
        return
    access = (access_key or "").strip()
    secret = (secret_key or "").strip()
    if is_placeholder_secret(access, min_length=8) or access.lower() in EXAMPLE_S3_KEYS:
        raise RuntimeError("S3_ACCESS_KEY is missing or still a placeholder")
    if (
        is_placeholder_secret(secret, min_length=16)
        or secret.lower() in EXAMPLE_S3_KEYS
    ):
        raise RuntimeError("S3_SECRET_KEY is missing or still a placeholder")


__all__ = ("StorageConfig", "StorageConfigClass", "require_s3_credentials")
