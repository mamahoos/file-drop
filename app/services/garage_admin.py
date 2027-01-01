from __future__ import annotations

import json
import urllib.error
import urllib.request
from typing import Any

from app.config.storage import StorageConfig

_ALLOWED_DISK_KEYS = frozenset({"ok", "used_bytes", "assigned_bytes"})


def disk_from_admin(
    layout: dict[str, Any], buckets: list[dict[str, Any]]
) -> tuple[int, int]:
    assigned = 0
    for role in layout.get("roles") or []:
        assigned += int(role.get("capacity") or 0)
    used = 0
    for bucket in buckets:
        used += int(bucket.get("bytes") or 0)
    return used, assigned


def strip_disk_secrets(payload: dict[str, Any]) -> dict[str, Any]:
    return {key: payload[key] for key in _ALLOWED_DISK_KEYS if key in payload}


def _call(url: str, token: str, path: str) -> Any:
    req = urllib.request.Request(
        url.rstrip("/") + path,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
        method="GET",
    )
    with urllib.request.urlopen(req, timeout=4) as resp:
        raw = resp.read()
        return json.loads(raw.decode()) if raw else None


def fetch_disk() -> dict[str, Any] | None:
    """Return Garage catalog bytes vs assigned layout capacity, or None.

    Public payloads must not include node ids, hostnames, or partition paths.
    """
    backend = (StorageConfig.backend or "").lower()
    url = (StorageConfig.garage_admin_url or "").strip()
    token = (StorageConfig.garage_admin_token or "").strip()
    if backend != "s3" or not url or not token:
        return None
    try:
        layout = _call(url, token, "/v1/layout")
        listing = _call(url, token, "/v1/bucket")
        if not isinstance(layout, dict) or not isinstance(listing, list):
            return {"ok": False}
        details: list[dict[str, Any]] = []
        for item in listing:
            bucket_id = str(item.get("id") or "")
            if not bucket_id:
                continue
            info = _call(url, token, f"/v1/bucket?id={bucket_id}")
            if isinstance(info, dict):
                details.append(info)
        used, assigned = disk_from_admin(layout, details)
        return strip_disk_secrets(
            {"ok": True, "used_bytes": used, "assigned_bytes": assigned}
        )
    except (
        urllib.error.URLError,
        TimeoutError,
        OSError,
        json.JSONDecodeError,
        ValueError,
    ):
        return {"ok": False}
