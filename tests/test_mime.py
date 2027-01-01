from app.services.mime import sniff_mime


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
