from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse
from fastapi.templating import Jinja2Templates

router = APIRouter(tags=["pages"])
templates = Jinja2Templates(directory="app/templates")


@router.get("/", response_class=HTMLResponse)
@router.get("/invite/{token}", response_class=HTMLResponse)
@router.get("/library", response_class=HTMLResponse)
@router.get("/people", response_class=HTMLResponse)
@router.get("/invites", response_class=HTMLResponse)
@router.get("/ops", response_class=HTMLResponse)
async def spa(request: Request):
    response = templates.TemplateResponse(request, "app.html")
    response.headers["Cache-Control"] = "no-store"
    return response


@router.get("/healthz")
async def healthz() -> dict[str, str]:
    return {"status": "ok"}
