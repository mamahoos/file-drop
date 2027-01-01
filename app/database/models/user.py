# ==========================================
#  USER MODEL
# ==========================================

from __future__ import annotations

from enum import Enum
from typing import TYPE_CHECKING

from sqlalchemy import BigInteger, Enum as SQLEnum, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.models.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.database.models.file import File


class UserRole(str, Enum):
    """User role enumeration."""

    DEVELOPER = "developer"
    SUPERUSER = "superuser"
    USER = "user"


def user_role_column(**kwargs):
    return mapped_column(
        SQLEnum(
            UserRole,
            name="userrole",
            values_callable=lambda members: [item.value for item in members],
            native_enum=True,
        ),
        **kwargs,
    )


class User(Base, TimestampMixin):
    """User model for authentication and authorization."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    email: Mapped[str | None] = mapped_column(String(256), nullable=True, index=True)
    hashed_password: Mapped[str] = mapped_column(String(256))
    role: Mapped[UserRole] = user_role_column(default=UserRole.USER)
    is_active: Mapped[bool] = mapped_column(default=True)
    upload_quota_bytes: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    upload_quota_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    uploaded_bytes: Mapped[int] = mapped_column(BigInteger, default=0)
    upload_count: Mapped[int] = mapped_column(Integer, default=0)
    allowed_mime_types: Mapped[str | None] = mapped_column(Text, nullable=True)

    files: Mapped[list["File"]] = relationship(
        "File",
        back_populates="uploader",
        cascade="all, delete-orphan",
    )
