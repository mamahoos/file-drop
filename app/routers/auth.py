from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_user, get_db
from app.database.models.user import User
from app.schemas.invite import InviteAccept, InvitePublic
from app.schemas.user import LoginRequest, MeResponse, Token, UserResponse
from app.services.admin_service import AdminService
from app.services.auth_service import AuthService
from app.services.invite_service import InviteService

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=Token)
async def login(
    login_data: LoginRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> Token:
    service = AuthService(db)
    token = await service.authenticate(login_data)
    user = await service.repo.get_by_username(login_data.username)
    if token is None:
        await AdminService(db).record(
            request,
            "auth.login_fail",
            user_id=user.id if user else None,
            details=f"username={login_data.username}",
        )
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )
    await AdminService(db).record(
        request,
        "auth.login_ok",
        user_id=user.id if user else None,
        details=f"username={login_data.username}",
    )
    return token


@router.get("/me", response_model=MeResponse)
async def me(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MeResponse:
    return await AuthService(db).to_me(current_user)


@router.get("/invite/{token}", response_model=InvitePublic)
async def preview_invite(
    token: str, db: AsyncSession = Depends(get_db)
) -> InvitePublic:
    preview = await InviteService(db).public_preview(token)
    if preview is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Invite not found"
        )
    return preview


@router.post("/invite/accept", response_model=UserResponse)
async def accept_invite(
    data: InviteAccept,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> UserResponse:
    service = InviteService(db)
    try:
        user = await service.accept(data)
    except PermissionError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc
    await AdminService(db).record(
        request,
        "invite.accept",
        user_id=user.id,
        details=f"username={user.username}",
        resource_type="user",
        resource_id=user.id,
    )
    return AuthService(db).to_response(user)
