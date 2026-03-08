# ==========================================
#  SERVICE LAYER: ADMIN PANEL
# ==========================================

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.models.audit_log import AuditLog
from app.database.models.blocked_ip import BlockedIP
from app.database.models.file import DownloadLink, File
from app.database.models.settings import Setting
from app.database.models.user import User
from app.repositories.audit_log import AuditLogRepository
from app.repositories.blocked_ip import BlockedIPRepository
from app.repositories.file import DownloadLinkRepository, FileRepository
from app.repositories.settings import SettingsRepository
from app.repositories.user import UserRepository


class AdminService:
    """Admin panel business logic."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.user_repo = UserRepository(db)
        self.file_repo = FileRepository(db)
        self.link_repo = DownloadLinkRepository(db)
        self.settings_repo = SettingsRepository(db)
        self.audit_repo = AuditLogRepository(db)
        self.blocked_repo = BlockedIPRepository(db)

    async def get_analytics(self) -> dict:
        """Get real-time analytics for admin dashboard."""
        # Total files and storage
        files_result = await self.db.execute(
            select(
                func.count(File.id).label("total_files"),
                func.coalesce(func.sum(File.size_bytes), 0).label("total_bytes"),
            )
        )
        row = files_result.one()
        total_files = row.total_files or 0
        total_bytes = row.total_bytes or 0

        # Total downloads
        downloads_result = await self.db.execute(
            select(func.coalesce(func.sum(DownloadLink.download_count), 0))
        )
        total_downloads = downloads_result.scalar() or 0

        # Active users
        users_result = await self.db.execute(
            select(func.count(User.id)).where(User.is_active == True)
        )
        active_users = users_result.scalar() or 0

        # Blocked IPs
        blocked_result = await self.db.execute(select(func.count(BlockedIP.id)))
        blocked_ips = blocked_result.scalar() or 0

        return {
            "total_files": total_files,
            "total_storage_bytes": total_bytes,
            "total_downloads": total_downloads,
            "active_users": active_users,
            "blocked_ips": blocked_ips,
        }

    async def log_audit(
        self,
        action: str,
        user_id: int | None = None,
        ip_address: str | None = None,
        details: str | None = None,
        resource_type: str | None = None,
        resource_id: int | None = None,
    ) -> None:
        """Log an audit event."""
        log = AuditLog(
            action=action,
            user_id=user_id,
            ip_address=ip_address,
            details=details,
            resource_type=resource_type,
            resource_id=resource_id,
        )
        self.db.add(log)
        await self.db.flush()

    async def get_setting(self, key: str) -> Setting | None:
        """Get setting by key."""
        return await self.settings_repo.get_by_key(key)

    async def set_setting(self, key: str, value: str, description: str | None = None) -> Setting:
        """Create or update setting."""
        setting = await self.settings_repo.get_by_key(key)
        if setting:
            setting.value = value
            if description is not None:
                setting.description = description
        else:
            setting = Setting(key=key, value=value, description=description)
            self.db.add(setting)
        await self.db.flush()
        await self.db.refresh(setting)
        return setting
