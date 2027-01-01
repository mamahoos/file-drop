from pathlib import Path

from app.core.limits import LIST_CAP


def test_list_cap_matches_people_and_library() -> None:
    assert LIST_CAP == 500
    root = Path(__file__).resolve().parents[1]
    admin = (root / "app/routers/admin.py").read_text(encoding="utf-8")
    files = (root / "app/services/file_service.py").read_text(encoding="utf-8")
    assert "Query(LIST_CAP, ge=1, le=LIST_CAP)" in admin
    assert "skip=skip, limit=limit" in files
