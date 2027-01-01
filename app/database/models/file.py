# ==========================================
#  FILE AND DOWNLOAD LINK MODELS
# ==========================================

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import BigInteger, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.models.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.database.models.user import User


class File(Base, TimestampMixin):
    """Stored file metadata."""

    __tablename__ = "files"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    filename: Mapped[str] = mapped_column(String(512), index=True)
    storage_path: Mapped[str] = mapped_column(String(1024), unique=True)
    size_bytes: Mapped[int] = mapped_column(BigInteger)
    mime_type: Mapped[str | None] = mapped_column(String(128), nullable=True)
    uploader_id: Mapped[int] = mapped_column(ForeignKey("users.id"))

    uploader: Mapped["User"] = relationship(
        "User",
        back_populates="files",
    )
    download_links: Mapped[list["DownloadLink"]] = relationship(
        "DownloadLink",
        back_populates="file",
        cascade="all, delete-orphan",
    )


class DownloadLink(Base, TimestampMixin):
    """Download link with expiration and access controls."""

    __tablename__ = "download_links"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    file_id: Mapped[int] = mapped_column(ForeignKey("files.id"))
    token: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    expires_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    max_downloads: Mapped[int | None] = mapped_column(Integer, nullable=True)
    download_count: Mapped[int] = mapped_column(Integer, default=0)
    link_password_hash: Mapped[str | None] = mapped_column(String(256), nullable=True)
    is_active: Mapped[bool] = mapped_column(default=True)

    file: Mapped["File"] = relationship(
        "File",
        back_populates="download_links",
    )
