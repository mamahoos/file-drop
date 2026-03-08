# ==========================================
#  BLOCKED IP REPOSITORY
# ==========================================

from sqlalchemy import select

from app.database.models.blocked_ip import BlockedIP
from app.repositories.base import BaseRepository


class BlockedIPRepository(BaseRepository[BlockedIP]):
    """Blocked IP repository."""

    def __init__(self, session) -> None:
        super().__init__(session, BlockedIP)

    async def is_blocked(self, ip_address: str) -> bool:
        """Check if IP is blocked."""
        result = await self.session.execute(
            select(BlockedIP).where(BlockedIP.ip_address == ip_address)
        )
        return result.scalar_one_or_none() is not None
