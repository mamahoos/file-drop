# ==========================================
#  FILE SCHEMAS
# ==========================================

from datetime import datetime

from pydantic import BaseModel, Field


class DownloadLinkCreate(BaseModel):
    """Schema for creating download link options."""

    expires_at: datetime | None = None
    max_downloads: int | None = None
    link_password: str | None = None


class DownloadLinkResponse(BaseModel):
    """Schema for download link response."""

    id: int
    token: str
    download_url: str
    expires_at: datetime | None
    max_downloads: int | None
    download_count: int
    is_active: bool
    has_password: bool = False

    model_config = {"from_attributes": True}


class FileResponse(BaseModel):
    """Schema for file response."""

    id: int
    filename: str
    size_bytes: int
    mime_type: str | None
    created_at: datetime
    uploader_id: int | None = None
    uploader_username: str | None = None

    model_config = {"from_attributes": True}


class FileUploadResponse(BaseModel):
    """Schema for file upload response with download link."""

    file: FileResponse
    download_link: DownloadLinkResponse
