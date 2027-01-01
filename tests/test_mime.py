import pytest
from pydantic import ValidationError

from app.schemas.invite import InviteCreate
from app.schemas.user import UserUpdate
from app.services.mime import (
    effective_allowlist,
    mime_allowed,
    normalize_mime_allowlist,
    sniff_mime,
)


PNG = b"\x89PNG\r\n\x1a\n" + b"rest"


def test_sniff_png_jpeg_pdf_zip_and_text() -> None:
    assert sniff_mime(PNG) == "image/png"
    assert sniff_mime(b"\xff\xd8\xff\xe0JFIF") == "image/jpeg"
    assert sniff_mime(b"%PDF-1.4\n") == "application/pdf"
    assert sniff_mime(b"PK\x03\x04payload") == "application/zip"
    assert sniff_mime(b"hello world") == "text/plain"
    assert sniff_mime(b"\x00\x01\x02") == "application/octet-stream"


def test_sniff_ignores_empty_as_octet_stream() -> None:
    assert sniff_mime(b"") == "application/octet-stream"


def test_sniff_gif_webp_and_mp4_brands() -> None:
    assert sniff_mime(b"GIF87a....") == "image/gif"
    assert sniff_mime(b"GIF89a....") == "image/gif"
    assert sniff_mime(b"RIFF....WEBP....") == "image/webp"
    assert sniff_mime(b"\x00\x00\x00\x20ftypisom") == "video/mp4"
    assert sniff_mime(b"\x00\x00\x00\x20ftypmp42") == "video/mp4"


def test_sniff_heic_avif_are_not_mp4() -> None:
    assert sniff_mime(b"\x00\x00\x00\x20ftypheic") == "application/octet-stream"
    assert sniff_mime(b"\x00\x00\x00\x20ftypavif") == "application/octet-stream"


def test_mime_allowed_fail_closed_and_wildcards() -> None:
    assert mime_allowed("text/plain", []) is False
    assert mime_allowed("image/png", ["image/*"]) is True
    assert mime_allowed("video/mp4", ["image/*"]) is False
    assert mime_allowed("application/pdf", ["application/pdf"]) is True


def test_effective_allowlist_user_overrides_and_inherits() -> None:
    assert effective_allowlist("image/png", "text/plain") == ["image/png"]
    assert effective_allowlist(None, "text/plain,application/pdf") == [
        "text/plain",
        "application/pdf",
    ]
    assert effective_allowlist("", "text/plain") == ["text/plain"]
    assert effective_allowlist("  ", None) == []
    assert effective_allowlist(None, None) == []


def test_normalize_mime_allowlist_dedupes_and_lowercases() -> None:
    assert (
        normalize_mime_allowlist("image/png, IMAGE/PNG, text/plain")
        == "image/png,text/plain"
    )
    assert normalize_mime_allowlist("") == ""
    assert normalize_mime_allowlist("image/*") == "image/*"


def test_normalize_mime_allowlist_rejects_unsafe_and_junk() -> None:
    for raw in (
        "not-a-mime",
        "text/plain; charset=utf-8",
        "application/octet-stream",
        "text/html",
        "application/javascript",
        "image/svg+xml",
        "application/*",
        "*/*",
        "../../../etc/passwd",
        "image/png\ntext/plain",
    ):
        with pytest.raises(ValueError):
            normalize_mime_allowlist(raw)


def test_user_and_invite_mime_fields_normalize_or_reject() -> None:
    assert UserUpdate(allowed_mime_types=" TEXT/PLAIN ").allowed_mime_types == (
        "text/plain"
    )
    assert UserUpdate(allowed_mime_types="  ").allowed_mime_types is None
    with pytest.raises(ValidationError):
        UserUpdate(allowed_mime_types="text/html")
    assert InviteCreate(allowed_mime_types="image/png").allowed_mime_types == (
        "image/png"
    )
    with pytest.raises(ValidationError):
        InviteCreate(allowed_mime_types="application/octet-stream")
