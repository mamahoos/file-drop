# ==========================================
#  AUDIT LOG REPOSITORY
# ==========================================

from sqlalchemy import select

from app.database.models.audit_log import AuditLog
from app.repositories.base import BaseRepository


class AuditLogRepository(BaseRepository[AuditLog]):
    """Audit log repository."""

    def __init__(self, session) -> None:
        super().__init__(session, AuditLog)

    async def list_recent(self, limit: int = 50) -> list[AuditLog]:
        result = await self.session.execute(
            select(AuditLog).order_by(AuditLog.id.desc()).limit(limit)
        )
        return list(result.scalars().all())
