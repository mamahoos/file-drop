from datetime import datetime
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from fastapi.responses import HTMLResponse, StreamingResponse
from starlette.responses import FileResponse as DiskFileResponse
from fastapi.templating import Jinja2Templates
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import AppConfig
from app.core.deps import get_current_user, get_db
from app.database.models.user import User
from app.schemas.file import DownloadLinkCreate, DownloadLinkResponse, FileResponse, FileUploadResponse
from app.services.file_service import FileService

router = APIRouter(tags=["files"])
templates = Jinja2Templates(directory="app/templates")


def _link_options(
    expires_at: datetime | None,
    max_downloads: int | None,
    link_password: str | None,
) -> DownloadLinkCreate:
    return DownloadLinkCreate(
        expires_at=expires_at,
        max_downloads=max_downloads,
        link_password=link_password or None,
    )


@router.post("/api/files", response_model=FileUploadResponse)
async def upload_file(
    file: UploadFile = File(...),
    expires_at: datetime | None = Form(None),
    max_downloads: int | None = Form(None),
    link_password: str | None = Form(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FileUploadResponse:
    service = FileService(db)
    try:
        return await service.upload_file(
            user=current_user,
            upload=file,
            base_url=AppConfig.base_url,
            link_options=_link_options(expires_at, max_downloads, link_password),
        )
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/api/files", response_model=list[FileResponse])
async def list_files(
    all: bool = False,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[FileResponse]:
    service = FileService(db)
    files = await service.list_files(current_user, all_files=all)
    return [service.to_file_response(item) for item in files]


@router.delete("/api/files/{file_id}", status_code=204)
async def delete_file(
    file_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    try:
        await FileService(db).delete_file(current_user, file_id)
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.get("/api/files/{file_id}/links", response_model=list[DownloadLinkResponse])
async def list_links(
    file_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[DownloadLinkResponse]:
    try:
        return await FileService(db).list_links(current_user, file_id, AppConfig.base_url)
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/api/files/{file_id}/links", response_model=DownloadLinkResponse)
async def create_link(
    file_id: int,
    data: DownloadLinkCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DownloadLinkResponse:
    try:
        return await FileService(db).create_link(current_user, file_id, data, AppConfig.base_url)
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/api/links/{link_id}/revoke", status_code=204)
async def revoke_link(
    link_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    try:
        await FileService(db).revoke_link(current_user, link_id)
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.get("/d/{token}", response_class=HTMLResponse)
async def download_gate(token: str, request: Request, db: AsyncSession = Depends(get_db)):
    service = FileService(db)
    link = await service.inspect_link(token)
    if link is None or service.link_status(link) != "ok":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found or link expired")
    return templates.TemplateResponse(
        request,
        "unlock.html",
        {"token": token, "needs_password": bool(link.link_password_hash)},
    )


@router.get("/files/{token}")
@router.post("/files/{token}")
async def download_file(
    token: str,
    request: Request,
    password: str | None = None,
    db: AsyncSession = Depends(get_db),
):
    service = FileService(db)
    link = await service.inspect_link(token)
    if link is None or service.link_status(link) != "ok":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found or link expired")

    if request.method == "POST":
        form = await request.form()
        password = str(form.get("password") or "") or password

    if not service.password_ok(link, password):
        if request.headers.get("accept", "").find("text/html") >= 0:
            return templates.TemplateResponse(
                request,
                "unlock.html",
                {
                    "token": token,
                    "needs_password": True,
                    "error": "Wrong password" if password else None,
                },
                status_code=401,
            )
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Password required")

    await service.increment_download_count(token)
    filename = link.file.filename
    mime = link.file.mime_type or "application/octet-stream"
    disposition = f"attachment; filename*=UTF-8''{quote(filename)}"
    cache = "private, no-store" if link.link_password_hash else "public, max-age=300, s-maxage=3600"
    headers = {"Content-Disposition": disposition, "Cache-Control": cache, "X-Content-Type-Options": "nosniff"}

    local = service.storage.open_path(link.file.storage_path)
    if local is not None:
        return DiskFileResponse(local, media_type=mime, filename=filename, headers=headers)

    return StreamingResponse(
        service.storage.iter_bytes(link.file.storage_path),
        media_type=mime,
        headers=headers,
    )
