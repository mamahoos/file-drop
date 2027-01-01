from fastapi import Request

from app.config import AppConfig


def get_client_ip(request: Request) -> str:
    """Client IP. X-Forwarded-For is used only when TRUST_PROXY is on."""
    if AppConfig.trust_proxy:
        forwarded = request.headers.get("X-Forwarded-For")
        if forwarded:
            return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"
