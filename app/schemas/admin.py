# ==========================================
#  ADMIN SCHEMAS
# ==========================================

from pydantic import BaseModel, Field


class SettingUpdate(BaseModel):
    """Schema for updating a setting."""

    value: str = Field(...)
    description: str | None = None
