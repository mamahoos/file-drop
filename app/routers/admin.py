from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import StorageConfig
from app.core.deps import get_current_developer, get_current_superuser, get_db
from app.core.security import get_password_hash
from app.database.models.user import User, UserRole
from app.repositories.user import UserRepository
from app.schemas.admin import SettingUpdate
from app.schemas.invite import InviteCreate, InviteResponse
from app.schemas.user import UserResponse, UserUpdate
from app.services.admin_service import AdminService
from app.services.invite_service import InviteService

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/analytics")
async def get_analytics(
    current_user: User = Depends(get_current_superuser),
    db: AsyncSession = Depends(get_db),
) -> dict:
    payload = await AdminService(db).get_analytics()
    return JSONResponse(payload, headers={"Cache-Control": "private, no-store"})


@router.get("/abuse")
async def list_abuse(
    current_user: User = Depends(get_current_superuser),
    db: AsyncSession = Depends(get_db),
) -> dict:
    payload = await AdminService(db).list_abuse()
    return JSONResponse(payload, headers={"Cache-Control": "private, no-store"})


@router.get("/audit")
async def list_audit(
    current_user: User = Depends(get_current_superuser),
    db: AsyncSession = Depends(get_db),
    limit: int = 50,
) -> list[dict]:
    payload = await AdminService(db).list_audit(limit)
    return JSONResponse(payload, headers={"Cache-Control": "private, no-store"})


@router.get("/users", response_model=list[UserResponse])
async def list_users(
    current_user: User = Depends(get_current_superuser),
    db: AsyncSession = Depends(get_db),
) -> list[User]:
    return await UserRepository(db).get_all()


@router.patch("/users/{user_id}", response_model=UserResponse)
async def update_user(
    user_id: int,
    data: UserUpdate,
    request: Request,
    current_user: User = Depends(get_current_superuser),
    db: AsyncSession = Depends(get_db),
) -> User:
    repo = UserRepository(db)
    user = await repo.get_by_id(user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    if user.role == UserRole.DEVELOPER and current_user.role != UserRole.DEVELOPER:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot modify a developer",
        )
    if data.role == UserRole.DEVELOPER and current_user.role != UserRole.DEVELOPER:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot grant developer")
    if data.is_active is False and user.id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot disable your own account",
        )
    payload = data.model_dump(exclude_unset=True)
    password = payload.pop("password", None)
    reset_usage = payload.pop("reset_usage", False)
    for key, value in payload.items():
        setattr(user, key, value)
    if reset_usage:
        user.uploaded_bytes = 0
        user.upload_count = 0
    if password:
        user.hashed_password = get_password_hash(password)
    await db.flush()
    await db.refresh(user)
    fields = list(payload)
    if reset_usage:
        fields.append("reset_usage")
    if password:
        fields.append("password_set")
    await AdminService(db).record(
        request,
        "user.update",
        user_id=current_user.id,
        details=f"target={user.username} fields={','.join(fields) or 'none'}",
        resource_type="user",
        resource_id=user.id,
    )
    return user


@router.get("/invites", response_model=list[InviteResponse])
async def list_invites(
    current_user: User = Depends(get_current_superuser),
    db: AsyncSession = Depends(get_db),
) -> list[InviteResponse]:
    service = InviteService(db)
    return [service.to_response(item) for item in await service.list_recent()]


@router.post("/invites", response_model=InviteResponse)
async def create_invite(
    data: InviteCreate,
    request: Request,
    current_user: User = Depends(get_current_superuser),
    db: AsyncSession = Depends(get_db),
) -> InviteResponse:
    service = InviteService(db)
    invite = await service.create(current_user, data)
    await AdminService(db).record(
        request,
        "invite.mint",
        user_id=current_user.id,
        details=f"role={invite.role}",
        resource_type="invite",
        resource_id=invite.id,
    )
    return service.to_response(invite)


@router.post("/invites/{invite_id}/revoke", response_model=InviteResponse)
async def revoke_invite(
    invite_id: int,
    request: Request,
    current_user: User = Depends(get_current_superuser),
    db: AsyncSession = Depends(get_db),
) -> InviteResponse:
    service = InviteService(db)
    try:
        invite = await service.revoke(invite_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    if invite is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    await AdminService(db).record(
        request,
        "invite.revoke",
        user_id=current_user.id,
        details=f"role={invite.role}",
        resource_type="invite",
        resource_id=invite.id,
    )
    return service.to_response(invite)


@router.get("/settings")
async def list_settings(
    current_user: User = Depends(get_current_developer),
    db: AsyncSession = Depends(get_db),
):
    payload = await AdminService(db).public_settings()
    return JSONResponse(payload, headers={"Cache-Control": "private, no-store"})


@router.get("/settings/{key}")
async def get_setting(
    key: str,
    current_user: User = Depends(get_current_developer),
    db: AsyncSession = Depends(get_db),
):
    if key not in AdminService.ALLOWED_SETTINGS:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    setting = await AdminService(db).get_setting(key)
    if setting is None:
        if key == "mime_allowlist":
            return {"key": key, "value": StorageConfig.default_mime_allowlist, "source": "default"}
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    return {"key": setting.key, "value": setting.value, "source": "db"}


@router.put("/settings/{key}")
async def set_setting(
    key: str,
    data: SettingUpdate,
    request: Request,
    current_user: User = Depends(get_current_developer),
    db: AsyncSession = Depends(get_db),
):
    if key not in AdminService.ALLOWED_SETTINGS:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unknown setting")
    service = AdminService(db)
    try:
        value = service.normalize_mime_allowlist(data.value) if key == "mime_allowlist" else data.value
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    setting = await service.set_setting(key, value, data.description)
    await service.record(
        request,
        "setting.update",
        user_id=current_user.id,
        details=f"key={key} rules={setting.value}",
        resource_type="setting",
        resource_id=setting.id,
    )
    return {"key": setting.key, "value": setting.value, "source": "db"}
