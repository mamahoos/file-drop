from datetime import datetime

from pydantic import BaseModel, Field, field_validator

from app.services.mime import optional_mime_allowlist

from app.database.models.user import UserRole


class InviteCreate(BaseModel):
    role: UserRole = UserRole.USER
    upload_quota_bytes: int | None = None
    upload_quota_count: int | None = None
    allowed_mime_types: str | None = None
    expires_hours: int | None = Field(default=None, ge=1, le=24 * 30)
    expires_at: datetime | None = None

    @field_validator("allowed_mime_types")
    @classmethod
    def _mime(cls, value: str | None) -> str | None:
        return optional_mime_allowlist(value)


class InviteAccept(BaseModel):
    token: str
    username: str = Field(..., min_length=1, max_length=64)
    password: str = Field(..., min_length=8, max_length=128)


class InviteResponse(BaseModel):
    id: int
    token: str
    role: UserRole
    upload_quota_bytes: int | None
    upload_quota_count: int | None
    allowed_mime_types: str | None
    expires_at: datetime | None
    used_at: datetime | None
    used_by_id: int | None
    used_by_username: str | None = None
    is_revoked: bool
    status: str
    invite_path: str

    model_config = {"from_attributes": True}


class InvitePublic(BaseModel):
    role: UserRole
    upload_quota_bytes: int | None
    upload_quota_count: int | None
    allowed_mime_types: str | None
    expires_at: datetime | None
    valid: bool
