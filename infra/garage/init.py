"""Idempotent Garage layout + bucket + key import via the admin HTTP API.

The official Garage image has no /bin/sh, so this runs in python:3.13-alpine.
"""

from __future__ import annotations

import json
import os
import time
import urllib.error
import urllib.request

ADMIN = os.environ.get("GARAGE_ADMIN_URL", "http://garage:3903").rstrip("/")
TOKEN = os.environ["GARAGE_ADMIN_TOKEN"]
BUCKET = os.environ.get("GARAGE_BUCKET", "fus-uploads")
KEY_ID = os.environ["GARAGE_KEY_ID"]
SECRET = os.environ["GARAGE_SECRET"]


def call(method: str, path: str, data: object | None = None) -> object:
    body = None if data is None else json.dumps(data).encode()
    req = urllib.request.Request(
        ADMIN + path,
        data=body,
        method=method,
        headers={
            "Authorization": f"Bearer {TOKEN}",
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=8) as resp:
        raw = resp.read()
        return json.loads(raw.decode()) if raw else None


def wait_ready() -> None:
    for _ in range(40):
        try:
            urllib.request.urlopen(ADMIN + "/health", timeout=3)
            return
        except (urllib.error.URLError, TimeoutError, OSError):
            time.sleep(2)
    raise SystemExit("garage admin API did not become ready")


def ensure_layout() -> None:
    layout = call("GET", "/v1/layout")
    assert isinstance(layout, dict)
    if layout.get("version", 0) >= 1 and layout.get("roles"):
        return
    status = call("GET", "/v1/status")
    assert isinstance(status, dict)
    node_id = status["node"]
    call(
        "POST",
        "/v1/layout",
        [
            {
                "id": node_id,
                "zone": "dc1",
                "capacity": 1_000_000_000,
                "tags": [],
            }
        ],
    )
    call("POST", "/v1/layout/apply", {"version": 1})


def ensure_bucket() -> str:
    buckets = call("GET", "/v1/bucket")
    assert isinstance(buckets, list)
    for item in buckets:
        if BUCKET in item.get("globalAliases", []):
            return str(item["id"])
    created = call("POST", "/v1/bucket", {"globalAlias": BUCKET})
    assert isinstance(created, dict)
    return str(created["id"])


def ensure_key(bucket_id: str) -> None:
    try:
        call(
            "POST",
            "/v1/key/import",
            {
                "accessKeyId": KEY_ID,
                "secretAccessKey": SECRET,
                "name": "fus-app",
            },
        )
    except urllib.error.HTTPError as exc:
        if exc.code not in (400, 409):
            raise
    call(
        "POST",
        "/v1/bucket/allow",
        {
            "bucketId": bucket_id,
            "accessKeyId": KEY_ID,
            "permissions": {"read": True, "write": True, "owner": True},
        },
    )


def main() -> None:
    wait_ready()
    ensure_layout()
    bucket_id = ensure_bucket()
    ensure_key(bucket_id)
    print("garage init done")


if __name__ == "__main__":
    main()
