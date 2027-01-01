# ==========================================
#  USER SCHEMAS
# ==========================================

from app.database.models.user import UserRole
from app.services.mime import optional_mime_allowlist
from pydantic import BaseModel, Field, field_validator


class UserCreate(BaseModel):
    """Schema for creating a user."""

    username: str = Field(..., min_length=1, max_length=64)
    password: str = Field(..., min_length=8, max_length=128)
    email: str | None = Field(None, max_length=256)
    role: UserRole = UserRole.USER
    upload_quota_bytes: int | None = None
    upload_quota_count: int | None = None
    allowed_mime_types: str | None = None

    @field_validator("allowed_mime_types")
    @classmethod
    def _mime(cls, value: str | None) -> str | None:
        return optional_mime_allowlist(value)


class UserUpdate(BaseModel):
    """Schema for updating a user."""

    password: str | None = Field(None, min_length=1)
    email: str | None = None
    role: UserRole | None = None
    is_active: bool | None = None
    upload_quota_bytes: int | None = None
    upload_quota_count: int | None = None
    allowed_mime_types: str | None = None
    reset_usage: bool | None = None

    @field_validator("allowed_mime_types")
    @classmethod
    def _mime(cls, value: str | None) -> str | None:
        return optional_mime_allowlist(value)


class UserResponse(BaseModel):
    """Schema for user response."""

    id: int
    username: str
    email: str | None
    role: UserRole
    is_active: bool
    upload_quota_bytes: int | None
    upload_quota_count: int | None
    uploaded_bytes: int
    upload_count: int
    allowed_mime_types: str | None

    model_config = {"from_attributes": True}


class MeResponse(UserResponse):
    """Signed-in session: identity plus origin upload policy for client-side refuse."""

    allow_uploads: bool
    max_file_size_bytes: int
    effective_mime_types: str


class Token(BaseModel):
    """JWT token response."""

    access_token: str
    token_type: str = "bearer"


class LoginRequest(BaseModel):
    """Login request schema."""

    username: str
    password: str
