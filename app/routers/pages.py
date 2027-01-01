from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.templating import Jinja2Templates

from app.services.health import snapshot

router = APIRouter(tags=["pages"])
templates = Jinja2Templates(directory="app/templates")


@router.get("/", response_class=HTMLResponse)
@router.get("/invite/{token}", response_class=HTMLResponse)
@router.get("/library", response_class=HTMLResponse)
@router.get("/people", response_class=HTMLResponse)
@router.get("/invites", response_class=HTMLResponse)
@router.get("/ops", response_class=HTMLResponse)
@router.get("/settings", response_class=HTMLResponse)
async def spa(request: Request):
    response = templates.TemplateResponse(request, "shell.html")
    response.headers["Cache-Control"] = "no-store"
    return response


@router.get("/healthz")
async def healthz():
    payload = await snapshot()
    code = 200 if payload["status"] == "ok" else 503
    return JSONResponse(
        payload,
        status_code=code,
        headers={"Cache-Control": "no-store"},
    )
