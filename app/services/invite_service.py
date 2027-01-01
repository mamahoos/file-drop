import secrets
from datetime import UTC, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.limits import LIST_CAP
from app.database.models.invite import Invite
from app.database.models.user import User, UserRole
from app.repositories.invite import InviteRepository
from app.repositories.user import UserRepository
from app.schemas.invite import InviteAccept, InviteCreate, InvitePublic, InviteResponse
from app.schemas.user import UserCreate
from app.services.auth_service import AuthService


class InviteService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.repo = InviteRepository(db)
        self.users = UserRepository(db)

    def status_of(self, invite: Invite) -> str:
        if invite.is_revoked:
            return "revoked"
        if invite.used_at is not None:
            return "used"
        if not self._usable(invite):
            return "expired"
        return "open"

    def to_response(self, invite: Invite) -> InviteResponse:
        rel = invite.__dict__.get("used_by")
        used_name = rel.username if rel is not None else None
        return InviteResponse(
            id=invite.id,
            token=invite.token,
            role=invite.role,
            upload_quota_bytes=invite.upload_quota_bytes,
            upload_quota_count=invite.upload_quota_count,
            allowed_mime_types=invite.allowed_mime_types,
            expires_at=invite.expires_at,
            used_at=invite.used_at,
            used_by_id=invite.used_by_id,
            used_by_username=used_name,
            is_revoked=invite.is_revoked,
            status=self.status_of(invite),
            invite_path=f"/invite/{invite.token}",
        )

    def _usable(self, invite: Invite) -> bool:
        if invite.is_revoked or invite.used_at is not None:
            return False
        if invite.expires_at:
            expires = invite.expires_at
            if expires.tzinfo is None:
                expires = expires.replace(tzinfo=UTC)
            if expires < datetime.now(UTC):
                return False
        return True

    async def create(self, creator: User, data: InviteCreate) -> Invite:
        expires = None
        if data.expires_at is not None:
            expires = data.expires_at
            if expires.tzinfo is None:
                expires = expires.replace(tzinfo=UTC)
        elif data.expires_hours:
            expires = datetime.now(UTC) + timedelta(hours=data.expires_hours)
        else:
            expires = datetime.now(UTC) + timedelta(hours=72)
        role = data.role
        if role == UserRole.DEVELOPER and creator.role != UserRole.DEVELOPER:
            role = UserRole.USER
        invite = Invite(
            token=secrets.token_urlsafe(32),
            created_by_id=creator.id,
            role=role,
            upload_quota_bytes=data.upload_quota_bytes,
            upload_quota_count=data.upload_quota_count,
            allowed_mime_types=data.allowed_mime_types,
            expires_at=expires,
        )
        self.db.add(invite)
        await self.db.flush()
        await self.db.refresh(invite)
        return invite

    async def public_preview(self, token: str) -> InvitePublic | None:
        invite = await self.repo.get_by_token(token)
        if invite is None:
            return None
        return InvitePublic(
            role=invite.role,
            upload_quota_bytes=invite.upload_quota_bytes,
            upload_quota_count=invite.upload_quota_count,
            allowed_mime_types=invite.allowed_mime_types,
            expires_at=invite.expires_at,
            valid=self._usable(invite),
        )

    async def accept(self, data: InviteAccept) -> User:
        invite = await self.repo.get_by_token(data.token)
        if invite is None or not self._usable(invite):
            raise PermissionError("Invite is invalid or expired")
        if await self.users.get_by_username(data.username):
            raise ValueError("Username already exists")
        auth = AuthService(self.db)
        user = await auth.create_user(
            UserCreate(
                username=data.username,
                password=data.password,
                role=invite.role,
                upload_quota_bytes=invite.upload_quota_bytes,
                upload_quota_count=invite.upload_quota_count,
                allowed_mime_types=invite.allowed_mime_types,
            )
        )
        invite.used_at = datetime.now(UTC)
        invite.used_by_id = user.id
        await self.db.flush()
        return user

    async def revoke(self, invite_id: int) -> Invite | None:
        invite = await self.repo.get_by_id(invite_id)
        if invite is None:
            return None
        if invite.used_at is not None:
            raise ValueError("Invite already used")
        invite.is_revoked = True
        await self.db.flush()
        return invite

    async def list_recent(self, skip: int = 0, limit: int = LIST_CAP) -> list[Invite]:
        return await self.repo.list_recent(skip=skip, limit=limit)

    async def count_all(self) -> int:
        return await self.repo.count_all()
