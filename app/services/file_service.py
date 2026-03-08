# ==========================================
#  SERVICE LAYER: FILE MANAGEMENT
# ==========================================

import mimetypes
import secrets
from datetime import UTC, datetime
from pathlib import Path

import aiofiles
from fastapi import UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.models.file import DownloadLink, File
from app.database.models.user import User, UserRole
from app.repositories.file import DownloadLinkRepository, FileRepository
from app.repositories.settings import SettingsRepository
from app.schemas.file import (
    DownloadLinkCreate,
    DownloadLinkResponse,
    FileResponse,
    FileUploadResponse,
)


class FileService:
    """File upload/download business logic."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.file_repo = FileRepository(db)
        self.link_repo = DownloadLinkRepository(db)
        self.settings_repo = SettingsRepository(db)

    async def get_upload_allowed(self) -> bool:
        """Check if uploads are allowed (from settings, cached in Redis)."""
        val = await self.settings_repo.get_value("allow_uploads", "true")
        return val.lower() in ("true", "1", "yes")

    async def get_max_file_size(self) -> int:
        """Get max file size in bytes from settings."""
        val = await self.settings_repo.get_value("max_file_size_bytes", "104857600")
        return int(val)  # Default 100MB

    async def check_user_quota(self, user: User, file_size: int) -> bool:
        """Check if user has quota for upload."""
        if user.role in (UserRole.DEVELOPER, UserRole.SUPERUSER):
            return True
        if user.upload_quota_bytes is not None:
            if user.uploaded_bytes + file_size > user.upload_quota_bytes:
                return False
        if user.upload_quota_count is not None:
            if user.upload_count >= user.upload_quota_count:
                return False
        return True

    async def upload_file(
        self,
        user: User,
        upload: UploadFile,
        storage_root: Path,
        base_url: str,
        link_options: DownloadLinkCreate | None = None,
    ) -> FileUploadResponse:
        """Upload file and create download link."""
        content = await upload.read()
        size = len(content)

        if not await self.get_upload_allowed():
            raise PermissionError("Uploads are currently disabled")

        max_size = await self.get_max_file_size()
        if size > max_size:
            raise ValueError(f"File exceeds max size of {max_size} bytes")

        if not await self.check_user_quota(user, size):
            raise ValueError("Upload quota exceeded")

        token = secrets.token_hex(32)
        ext = Path(upload.filename or "file").suffix
        storage_filename = f"{token}{ext}"
        storage_path = storage_root / storage_filename
        storage_path.parent.mkdir(parents=True, exist_ok=True)

        async with aiofiles.open(storage_path, "wb") as f:
            await f.write(content)

        mime_type = mimetypes.guess_type(upload.filename or "")[0]

        file = File(
            filename=upload.filename or "unnamed",
            storage_path=str(storage_path),
            size_bytes=size,
            mime_type=mime_type,
            uploader_id=user.id,
        )
        self.db.add(file)
        await self.db.flush()

        link_password_hash = None
        if link_options and link_options.link_password:
            from app.core.security import get_password_hash

            link_password_hash = get_password_hash(link_options.link_password)

        link = DownloadLink(
            file_id=file.id,
            token=token,
            expires_at=link_options.expires_at if link_options else None,
            max_downloads=link_options.max_downloads if link_options else None,
            link_password_hash=link_password_hash,
        )
        self.db.add(link)
        await self.db.flush()

        user.uploaded_bytes += size
        user.upload_count += 1

        await self.db.flush()
        await self.db.refresh(file)
        await self.db.refresh(link)

        download_url = f"{base_url.rstrip('/')}/files/{token}"

        return FileUploadResponse(
            file=FileResponse(
                id=file.id,
                filename=file.filename,
                size_bytes=file.size_bytes,
                mime_type=file.mime_type,
                created_at=file.created_at,
            ),
            download_link=DownloadLinkResponse(
                id=link.id,
                token=link.token,
                download_url=download_url,
                expires_at=link.expires_at,
                max_downloads=link.max_downloads,
                download_count=link.download_count,
                is_active=link.is_active,
            ),
        )

    async def get_download_path(
        self,
        token: str,
        link_password: str | None = None,
    ) -> Path | None:
        """Validate download link and return file path. Returns None if invalid."""
        link = await self.link_repo.get_by_token(token)
        if link is None or not link.is_active:
            return None
        if link.expires_at and link.expires_at < datetime.now(UTC):
            return None
        if link.max_downloads is not None and link.download_count >= link.max_downloads:
            return None
        if link.link_password_hash:
            if not link_password:
                return None
            from app.core.security import verify_password

            if not verify_password(link_password, link.link_password_hash):
                return None

        return Path(link.file.storage_path)

    async def increment_download_count(self, token: str) -> None:
        """Increment download count for a link."""
        link = await self.link_repo.get_by_token(token)
        if link:
            link.download_count += 1
            await self.db.flush()
