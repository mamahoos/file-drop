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
