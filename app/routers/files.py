from datetime import datetime
from urllib.parse import quote

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    UploadFile,
    status,
)
from fastapi.responses import HTMLResponse, Response, StreamingResponse
from starlette.responses import FileResponse as DiskFileResponse
from fastapi.templating import Jinja2Templates
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import AppConfig
from app.core.deps import get_current_user, get_db
from app.core.limits import LIST_CAP
from app.core.http_range import parse_bytes_range
from app.database.models.user import User
from app.schemas.file import (
    DownloadLinkCreate,
    DownloadLinkResponse,
    FileResponse,
    FileUploadResponse,
)
from app.services.admin_service import AdminService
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
    request: Request,
    file: UploadFile = File(...),
    expires_at: datetime | None = Form(None),
    max_downloads: int | None = Form(None),
    link_password: str | None = Form(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FileUploadResponse:
    service = FileService(db)
    try:
        result = await service.upload_file(
            user=current_user,
            upload=file,
            base_url=AppConfig.base_url,
            link_options=_link_options(expires_at, max_downloads, link_password),
        )
    except PermissionError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)
        ) from exc
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc
    await AdminService(db).record(
        request,
        "file.upload",
        user_id=current_user.id,
        details=f"name={result.file.filename} bytes={result.file.size_bytes}",
        resource_type="file",
        resource_id=result.file.id,
    )
    return result


@router.get("/api/files", response_model=list[FileResponse])
async def list_files(
    response: Response,
    all: bool = False,
    skip: int = Query(0, ge=0),
    limit: int = Query(LIST_CAP, ge=1, le=LIST_CAP),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[FileResponse]:
    service = FileService(db)
    files, total = await service.list_files(
        current_user, all_files=all, skip=skip, limit=limit
    )
    response.headers["X-Total-Count"] = str(total)
    return [service.to_file_response(item) for item in files]


@router.delete("/api/files/{file_id}", status_code=204)
async def delete_file(
    file_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    try:
        await FileService(db).delete_file(current_user, file_id)
    except LookupError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)
        ) from exc
    await AdminService(db).record(
        request,
        "file.delete",
        user_id=current_user.id,
        resource_type="file",
        resource_id=file_id,
    )


@router.get("/api/files/{file_id}/links", response_model=list[DownloadLinkResponse])
async def list_links(
    file_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[DownloadLinkResponse]:
    try:
        return await FileService(db).list_links(
            current_user, file_id, AppConfig.base_url
        )
    except LookupError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)
        ) from exc


@router.post("/api/files/{file_id}/links", response_model=DownloadLinkResponse)
async def create_link(
    file_id: int,
    data: DownloadLinkCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DownloadLinkResponse:
    try:
        return await FileService(db).create_link(
            current_user, file_id, data, AppConfig.base_url
        )
    except LookupError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)
        ) from exc


@router.post("/api/links/{link_id}/revoke", status_code=204)
async def revoke_link(
    link_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    try:
        await FileService(db).revoke_link(current_user, link_id)
    except LookupError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)
        ) from exc
    await AdminService(db).record(
        request,
        "link.revoke",
        user_id=current_user.id,
        resource_type="link",
        resource_id=link_id,
    )


def _size_label(n: int | None) -> str:
    if n is None:
        return "—"
    if n < 1024:
        return f"{n} B"
    if n < 1048576:
        return f"{n / 1024:.1f} KB"
    if n < 1073741824:
        return f"{n / 1048576:.1f} MB"
    return f"{n / 1073741824:.2f} GB"


def _wants_html(request: Request) -> bool:
    accept = request.headers.get("accept", "")
    return "text/html" in accept


def _share_copy(
    status: str, filename: str | None, size_label: str, remaining, needs_password: bool
) -> tuple[str, str]:
    name = filename or "a file"
    if status == "missing":
        return "Download gate", "This link is not in the catalog. No file is attached."
    if status == "revoked":
        return name, "This gate was revoked. The object is not in this page."
    if status == "expired":
        return name, "This gate expired. The object is not in this page."
    if status == "exhausted":
        return (
            name,
            "This gate reached its download cap. The object is not in this page.",
        )
    bits = [size_label]
    if remaining is not None:
        bits.append(f"{remaining} download{'s' if remaining != 1 else ''} left")
    if needs_password:
        bits.append("password required on origin")
    bits.append("file bytes are not embedded")
    title = name if filename else "Download gate"
    return title, " · ".join(bits)


def _gate_context(
    service: FileService, link, token: str, request: Request, error: str | None = None
) -> dict:
    status = service.link_status(link) if link is not None else "missing"
    remaining = None
    if link is not None and link.max_downloads is not None:
        remaining = max(0, link.max_downloads - link.download_count)
    file = link.file if link is not None else None
    filename = file.filename if file else None
    size_label = _size_label(file.size_bytes if file else None)
    needs_password = bool(link and link.link_password_hash)
    og_title, og_description = _share_copy(
        status, filename, size_label, remaining, needs_password
    )
    origin = str(request.base_url).rstrip("/")
    return {
        "token": token,
        "needs_password": needs_password,
        "error": error,
        "status": status,
        "filename": filename,
        "size_label": size_label,
        "remaining": remaining,
        "expires_at": link.expires_at.isoformat() if link and link.expires_at else None,
        "og_title": og_title,
        "og_description": og_description,
        "og_image": f"{origin}/static/og.png",
        "canonical": f"{origin}/d/{token}",
    }


def _gate_response(request: Request, context: dict, status_code: int = 200):
    response = templates.TemplateResponse(
        request, "unlock.html", context, status_code=status_code
    )
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["CDN-Cache-Control"] = "no-store"
    response.headers["X-Robots-Tag"] = "noindex, nofollow"
    return response


def _download_cache_headers(link) -> dict[str, str]:
    if link.link_password_hash or link.max_downloads is not None:
        cache = "private, no-store"
        cdn = "no-store"
    else:
        cache = "public, max-age=60, s-maxage=300, stale-while-revalidate=60"
        cdn = "max-age=300"
    return {
        "Cache-Control": cache,
        "CDN-Cache-Control": cdn,
        "Surrogate-Control": cdn,
        "X-Content-Type-Options": "nosniff",
        "Accept-Ranges": "bytes",
        "Cross-Origin-Resource-Policy": "cross-origin",
    }


@router.get("/d/{token}", response_class=HTMLResponse)
async def download_gate(
    token: str, request: Request, db: AsyncSession = Depends(get_db)
):
    service = FileService(db)
    link = await service.inspect_link(token)
    if link is None:
        return _gate_response(
            request, _gate_context(service, None, token, request), status_code=404
        )
    if service.link_status(link) != "ok":
        return _gate_response(
            request, _gate_context(service, link, token, request), status_code=410
        )
    return _gate_response(request, _gate_context(service, link, token, request))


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
    gate_status = service.link_status(link) if link is not None else "missing"
    if link is None or gate_status in ("revoked", "expired", "missing"):
        if _wants_html(request):
            code = 404 if link is None else 410
            return _gate_response(
                request, _gate_context(service, link, token, request), status_code=code
            )
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found or link expired",
        )

    if request.method == "POST":
        ctype = request.headers.get("content-type", "")
        if "application/json" in ctype:
            body = await request.json()
            if isinstance(body, dict):
                password = str(body.get("password") or "") or password
        else:
            form = await request.form()
            password = str(form.get("password") or "") or password

    if not service.password_ok(link, password):
        if _wants_html(request):
            return _gate_response(
                request,
                _gate_context(
                    service,
                    link,
                    token,
                    request,
                    error="Wrong password" if password else None,
                ),
                status_code=401,
            )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Password required"
        )

    size = int(link.file.size_bytes or 0)
    try:
        rng = parse_bytes_range(request.headers.get("range"), size)
    except ValueError:
        return Response(
            status_code=status.HTTP_416_RANGE_NOT_SATISFIABLE,
            headers={"Content-Range": f"bytes */{size}", "Accept-Ranges": "bytes"},
        )

    range_start = None if rng is None else rng[0]
    if not service.may_download(link, range_start):
        if _wants_html(request):
            code = 404 if link is None else 410
            return _gate_response(
                request, _gate_context(service, link, token, request), status_code=code
            )
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found or link expired",
        )

    if service.should_count_download(range_start) and service.link_status(link) == "ok":
        await service.increment_download_count(token)

    filename = link.file.filename
    mime = link.file.mime_type or "application/octet-stream"
    disposition = f"attachment; filename*=UTF-8''{quote(filename)}"
    headers = {
        "Content-Disposition": disposition,
        **_download_cache_headers(link),
    }

    start = 0 if rng is None else rng[0]
    end = size - 1 if rng is None else rng[1]
    status_code = 200 if rng is None else 206
    if rng is not None:
        headers["Content-Range"] = f"bytes {start}-{end}/{size}"
    headers["Content-Length"] = str(end - start + 1)

    local = service.storage.open_path(link.file.storage_path)
    if local is not None and rng is None:
        return DiskFileResponse(
            local, media_type=mime, filename=filename, headers=headers
        )

    return StreamingResponse(
        service.storage.iter_bytes(
            link.file.storage_path, start if rng else None, end if rng else None
        ),
        status_code=status_code,
        media_type=mime,
        headers=headers,
    )
