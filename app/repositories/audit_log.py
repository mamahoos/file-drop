# ==========================================
#  AUDIT LOG REPOSITORY
# ==========================================

from sqlalchemy import func, select

from app.database.models.audit_log import AuditLog
from app.repositories.base import BaseRepository


class AuditLogRepository(BaseRepository[AuditLog]):
    """Audit log repository."""

    def __init__(self, session) -> None:
        super().__init__(session, AuditLog)

    async def list_recent(self, skip: int = 0, limit: int = 50) -> list[AuditLog]:
        result = await self.session.execute(
            select(AuditLog).order_by(AuditLog.id.desc()).offset(skip).limit(limit)
        )
        return list(result.scalars().all())

    async def count_all(self) -> int:
        result = await self.session.execute(select(func.count()).select_from(AuditLog))
        return int(result.scalar_one())
