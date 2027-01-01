# ==========================================
#  FILE REPOSITORY
# ==========================================

from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from app.database.models.file import DownloadLink, File
from app.repositories.base import BaseRepository


class FileRepository(BaseRepository[File]):
    """File repository."""

    def __init__(self, session) -> None:
        super().__init__(session, File)

    async def get_by_storage_path(self, storage_path: str) -> File | None:
        """Get file by storage path."""
        result = await self.session.execute(
            select(File).where(File.storage_path == storage_path)
        )
        return result.scalar_one_or_none()

    async def get_by_uploader(
        self,
        uploader_id: int,
        skip: int = 0,
        limit: int = 100,
    ) -> list[File]:
        """Get files by uploader."""
        result = await self.session.execute(
            select(File)
            .options(selectinload(File.uploader))
            .where(File.uploader_id == uploader_id)
            .offset(skip)
            .limit(limit)
            .order_by(File.created_at.desc())
        )
        return list(result.scalars().all())

    async def count_by_uploader(self, uploader_id: int) -> int:
        result = await self.session.execute(
            select(func.count())
            .select_from(File)
            .where(File.uploader_id == uploader_id)
        )
        return int(result.scalar_one())

    async def count_all(self) -> int:
        result = await self.session.execute(select(func.count()).select_from(File))
        return int(result.scalar_one())

    async def list_recent(self, skip: int = 0, limit: int = 100) -> list[File]:
        result = await self.session.execute(
            select(File)
            .options(selectinload(File.uploader))
            .offset(skip)
            .limit(limit)
            .order_by(File.created_at.desc())
        )
        return list(result.scalars().all())


class DownloadLinkRepository(BaseRepository[DownloadLink]):
    """Download link repository."""

    def __init__(self, session) -> None:
        super().__init__(session, DownloadLink)

    async def get_by_token(self, token: str) -> DownloadLink | None:
        """Get download link by token."""
        result = await self.session.execute(
            select(DownloadLink)
            .options(selectinload(DownloadLink.file))
            .where(DownloadLink.token == token)
        )
        return result.scalar_one_or_none()

    async def list_for_file(self, file_id: int) -> list[DownloadLink]:
        result = await self.session.execute(
            select(DownloadLink)
            .where(DownloadLink.file_id == file_id)
            .order_by(DownloadLink.created_at.desc())
        )
        return list(result.scalars().all())
