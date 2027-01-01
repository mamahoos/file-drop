from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_web_shell_title_is_file_drop() -> None:
    html = (ROOT / "web/index.html").read_text()
    assert "<title>File Drop</title>" in html
    assert "viewport-fit=cover" in html


def test_web_css_keeps_hatch_tokens_not_saas_blue() -> None:
    css = (ROOT / "web/src/index.css").read_text()
    assert "--patina: #4ade80" in css
    assert "Recursive" in css
    assert "Inter" not in css
    assert "#2563EB" not in css
    assert '@import "tailwindcss"' in css


def test_web_dockerfile_builds_dist_into_static_web_server() -> None:
    dockerfile = (ROOT / "web/Dockerfile").read_text()
    assert "npm run build" in dockerfile
    assert "static-web-server" in dockerfile
    assert "nginx" not in dockerfile.lower()
