# ==========================================
#  FILES ROUTER: UPLOAD / DOWNLOAD
# ==========================================

import mimetypes
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile, status
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.templating import Jinja2Templates
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import AppConfig
from app.core.deps import get_current_superuser, get_db
from app.database.models.user import User
from app.services.file_service import FileService

router = APIRouter(tags=["files"])

storage_root = Path(AppConfig.upload_dir)
storage_root.mkdir(parents=True, exist_ok=True)

templates = Jinja2Templates(directory="app/templates")


@router.get("/", response_class=HTMLResponse)
async def home(request: Request):
    """Serve upload form (public)."""
    return templates.TemplateResponse("index.html", {"request": request})


@router.post("/upload", response_class=HTMLResponse)
async def upload_file(
    request: Request,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_superuser),
    db: AsyncSession = Depends(get_db),
):
    """Upload file (admin/superuser only)."""
    service = FileService(db)
    try:
        result = await service.upload_file(
            user=current_user,
            upload=file,
            storage_root=storage_root,
            base_url=AppConfig.base_url,
        )
    except PermissionError as e:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    return templates.TemplateResponse(
        "success.html",
        {
            "request": request,
            "download_link": result.download_link.download_url,
        },
    )


@router.get("/files/{token}")
async def download_file(
    token: str,
    request: Request,
    password: str | None = None,
    db: AsyncSession = Depends(get_db),
) -> FileResponse:
    """Public download endpoint (rate limited per IP)."""
    service = FileService(db)
    path = await service.get_download_path(token, link_password=password)
    if path is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found or link expired",
        )
    if not path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found",
        )

    await service.increment_download_count(token)

    filename = path.name
    mime_type = mimetypes.guess_type(filename)[0] or "application/octet-stream"

    return FileResponse(
        path,
        media_type=mime_type,
        filename=filename,
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )
