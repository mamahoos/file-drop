# ==========================================
#  SERVICE LAYER: AUTHENTICATION
# ==========================================

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import create_access_token, get_password_hash, verify_password
from app.database.models.user import User
from app.repositories.user import UserRepository
from app.schemas.user import LoginRequest, MeResponse, Token, UserCreate, UserResponse
from app.services.file_service import FileService


class AuthService:
    """Authentication service."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.repo = UserRepository(db)

    async def authenticate(self, login: LoginRequest) -> Token | None:
        """Authenticate user and return JWT token."""
        user = await self.repo.get_by_username(login.username)
        if user is None:
            return None
        if not verify_password(login.password, user.hashed_password):
            return None
        if not user.is_active:
            return None
        token = create_access_token(subject=user.id)
        return Token(access_token=token)

    async def create_user(self, data: UserCreate) -> User:
        """Create a new user."""
        hashed = get_password_hash(data.password)
        user = User(
            username=data.username,
            email=data.email,
            hashed_password=hashed,
            role=data.role,
            upload_quota_bytes=data.upload_quota_bytes,
            upload_quota_count=data.upload_quota_count,
            allowed_mime_types=data.allowed_mime_types,
        )
        self.db.add(user)
        await self.db.flush()
        await self.db.refresh(user)
        return user

    def to_response(self, user: User) -> UserResponse:
        """Convert User model to UserResponse schema."""
        return UserResponse(
            id=user.id,
            username=user.username,
            email=user.email,
            role=user.role,
            is_active=user.is_active,
            upload_quota_bytes=user.upload_quota_bytes,
            upload_quota_count=user.upload_quota_count,
            uploaded_bytes=user.uploaded_bytes,
            upload_count=user.upload_count,
            allowed_mime_types=user.allowed_mime_types,
        )

    async def to_me(self, user: User) -> MeResponse:
        policy = await FileService(self.db).session_policy(user)
        return MeResponse(**self.to_response(user).model_dump(), **policy)
