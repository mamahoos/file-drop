import secrets
from datetime import UTC, datetime

from fastapi import UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import StorageConfig
from app.core.limits import LIST_CAP
from app.core.security import get_password_hash, verify_password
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
from app.services.mime import effective_allowlist, mime_allowed, sniff_mime
from app.services.storage import ObjectStorage, get_storage


class FileService:
    def __init__(self, db: AsyncSession, storage: ObjectStorage | None = None) -> None:
        self.db = db
        self.file_repo = FileRepository(db)
        self.link_repo = DownloadLinkRepository(db)
        self.settings_repo = SettingsRepository(db)
        self.storage = storage or get_storage()

    def can_manage(self, user: User, file: File) -> bool:
        if user.role in (UserRole.DEVELOPER, UserRole.SUPERUSER):
            return True
        return file.uploader_id == user.id

    async def get_upload_allowed(self) -> bool:
        val = await self.settings_repo.get_value("allow_uploads", "true")
        return val.lower() in ("true", "1", "yes")

    async def get_max_file_size(self) -> int:
        val = await self.settings_repo.get_value("max_file_size_bytes", "104857600")
        return int(val)

    async def get_global_mime(self) -> str:
        return await self.settings_repo.get_value(
            "mime_allowlist",
            StorageConfig.default_mime_allowlist,
        )

    async def session_policy(self, user: User) -> dict:
        allow = await self.get_upload_allowed()
        max_size = await self.get_max_file_size()
        global_mime = await self.get_global_mime()
        effective = effective_allowlist(user.allowed_mime_types, global_mime)
        return {
            "allow_uploads": allow,
            "max_file_size_bytes": max_size,
            "effective_mime_types": ",".join(effective),
        }

    async def check_user_quota(self, user: User, file_size: int) -> bool:
        if user.role in (UserRole.DEVELOPER, UserRole.SUPERUSER):
            return True
        if user.upload_quota_bytes is not None:
            if user.uploaded_bytes + file_size > user.upload_quota_bytes:
                return False
        if user.upload_quota_count is not None:
            if user.upload_count >= user.upload_quota_count:
                return False
        return True

    def to_file_response(
        self, file: File, *, uploader_username: str | None = None
    ) -> FileResponse:
        uploader = getattr(file, "uploader", None)
        name = uploader_username
        if name is None and uploader is not None:
            name = uploader.username
        return FileResponse(
            id=file.id,
            filename=file.filename,
            size_bytes=file.size_bytes,
            mime_type=file.mime_type,
            created_at=file.created_at,
            uploader_id=file.uploader_id,
            uploader_username=name,
        )

    def to_link_response(
        self, link: DownloadLink, base_url: str
    ) -> DownloadLinkResponse:
        return DownloadLinkResponse(
            id=link.id,
            token=link.token,
            download_url=f"{base_url.rstrip('/')}/files/{link.token}",
            expires_at=link.expires_at,
            max_downloads=link.max_downloads,
            download_count=link.download_count,
            is_active=link.is_active,
            has_password=bool(link.link_password_hash),
        )

    async def list_files(
        self,
        user: User,
        *,
        all_files: bool = False,
        skip: int = 0,
        limit: int = LIST_CAP,
    ) -> tuple[list[File], int]:
        if all_files and user.role in (UserRole.DEVELOPER, UserRole.SUPERUSER):
            files = await self.file_repo.list_recent(skip=skip, limit=limit)
            total = await self.file_repo.count_all()
            return files, total
        files = await self.file_repo.get_by_uploader(user.id, skip=skip, limit=limit)
        total = await self.file_repo.count_by_uploader(user.id)
        return files, total

    async def upload_file(
        self,
        user: User,
        upload: UploadFile,
        base_url: str,
        link_options: DownloadLinkCreate | None = None,
    ) -> FileUploadResponse:
        content = await upload.read()
        size = len(content)

        if not await self.get_upload_allowed():
            raise PermissionError("Uploads are currently disabled")

        max_size = await self.get_max_file_size()
        if size > max_size:
            raise ValueError(f"File exceeds max size of {max_size} bytes")

        if not await self.check_user_quota(user, size):
            raise ValueError("Upload quota exceeded")

        mime_type = sniff_mime(content)
        if user.role not in (UserRole.DEVELOPER, UserRole.SUPERUSER):
            allow = effective_allowlist(
                user.allowed_mime_types, await self.get_global_mime()
            )
            if not mime_allowed(mime_type, allow):
                raise ValueError("File type is not allowed")

        key = self.storage.new_key(upload.filename or "file")
        location = self.storage.put(key, content, mime_type)

        file = File(
            filename=upload.filename or "unnamed",
            storage_path=location,
            size_bytes=size,
            mime_type=mime_type,
            uploader_id=user.id,
        )
        self.db.add(file)
        await self.db.flush()

        link = await self._create_link(file, link_options)

        user.uploaded_bytes += size
        user.upload_count += 1
        await self.db.flush()
        await self.db.refresh(file)
        await self.db.refresh(link)

        return FileUploadResponse(
            file=self.to_file_response(file, uploader_username=user.username),
            download_link=self.to_link_response(link, base_url),
        )

    async def _create_link(
        self,
        file: File,
        link_options: DownloadLinkCreate | None,
    ) -> DownloadLink:
        password_hash = None
        if link_options and link_options.link_password:
            password_hash = get_password_hash(link_options.link_password)
        link = DownloadLink(
            file_id=file.id,
            token=secrets.token_urlsafe(32),
            expires_at=link_options.expires_at if link_options else None,
            max_downloads=link_options.max_downloads if link_options else None,
            link_password_hash=password_hash,
        )
        self.db.add(link)
        await self.db.flush()
        return link

    async def create_link(
        self,
        user: User,
        file_id: int,
        options: DownloadLinkCreate,
        base_url: str,
    ) -> DownloadLinkResponse:
        file = await self.file_repo.get_by_id(file_id)
        if file is None or not self.can_manage(user, file):
            raise LookupError("File not found")
        link = await self._create_link(file, options)
        await self.db.refresh(link)
        return self.to_link_response(link, base_url)

    async def list_links(
        self, user: User, file_id: int, base_url: str
    ) -> list[DownloadLinkResponse]:
        file = await self.file_repo.get_by_id(file_id)
        if file is None or not self.can_manage(user, file):
            raise LookupError("File not found")
        links = await self.link_repo.list_for_file(file_id)
        return [self.to_link_response(link, base_url) for link in links]

    async def revoke_link(self, user: User, link_id: int) -> None:
        link = await self.link_repo.get_by_id(link_id)
        if link is None:
            raise LookupError("Link not found")
        file = await self.file_repo.get_by_id(link.file_id)
        if file is None or not self.can_manage(user, file):
            raise LookupError("Link not found")
        link.is_active = False
        await self.db.flush()

    async def delete_file(self, user: User, file_id: int) -> None:
        file = await self.file_repo.get_by_id(file_id)
        if file is None or not self.can_manage(user, file):
            raise LookupError("File not found")
        self.storage.delete(file.storage_path)
        await self.db.delete(file)
        await self.db.flush()

    async def inspect_link(self, token: str) -> DownloadLink | None:
        return await self.link_repo.get_by_token(token)

    def may_download(self, link: DownloadLink, range_start: int | None) -> bool:
        """Follow-on Range requests may finish a counted download after the cap."""
        status = self.link_status(link)
        if status == "ok":
            return True
        if (
            status == "exhausted"
            and range_start is not None
            and range_start > 0
            and link.download_count > 0
        ):
            return True
        return False

    def should_count_download(self, range_start: int | None) -> bool:
        return range_start is None or range_start == 0

    def link_status(self, link: DownloadLink) -> str:
        if not link.is_active:
            return "revoked"
        if link.expires_at:
            expires = link.expires_at
            if expires.tzinfo is None:
                expires = expires.replace(tzinfo=UTC)
            if expires < datetime.now(UTC):
                return "expired"
        if link.max_downloads is not None and link.download_count >= link.max_downloads:
            return "exhausted"
        return "ok"

    def password_ok(self, link: DownloadLink, password: str | None) -> bool:
        if not link.link_password_hash:
            return True
        if not password:
            return False
        return verify_password(password, link.link_password_hash)

    async def increment_download_count(self, token: str) -> None:
        link = await self.link_repo.get_by_token(token)
        if link:
            link.download_count += 1
            await self.db.flush()
