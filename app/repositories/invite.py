from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.database.models.invite import Invite
from app.repositories.base import BaseRepository


class InviteRepository(BaseRepository[Invite]):
    def __init__(self, session) -> None:
        super().__init__(session, Invite)

    async def get_by_token(self, token: str) -> Invite | None:
        result = await self.session.execute(select(Invite).where(Invite.token == token))
        return result.scalar_one_or_none()

    async def list_recent(self, limit: int = 100) -> list[Invite]:
        result = await self.session.execute(
            select(Invite)
            .options(selectinload(Invite.used_by))
            .order_by(Invite.created_at.desc())
            .limit(limit)
        )
        return list(result.scalars().all())
