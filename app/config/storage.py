from pydantic import Field

from app.config.base import BaseConfig


class StorageConfigClass(BaseConfig):
    backend: str = Field(default="local", alias="STORAGE_BACKEND")
    s3_endpoint: str = Field(default="http://garage:3900", alias="S3_ENDPOINT")
    s3_region: str = Field(default="garage", alias="S3_REGION")
    s3_bucket: str = Field(default="fus-uploads", alias="S3_BUCKET")
    s3_access_key: str = Field(default="", alias="S3_ACCESS_KEY")
    s3_secret_key: str = Field(default="", alias="S3_SECRET_KEY")
    bootstrap_username: str | None = Field(default=None, alias="BOOTSTRAP_USERNAME")
    bootstrap_password: str | None = Field(default=None, alias="BOOTSTRAP_PASSWORD")
    default_mime_allowlist: str = Field(
        default="image/*,application/pdf,text/plain,application/zip,video/mp4",
        alias="DEFAULT_MIME_ALLOWLIST",
    )


StorageConfig = StorageConfigClass()  # type: ignore[call-arg]
__all__ = ("StorageConfig", "StorageConfigClass")
