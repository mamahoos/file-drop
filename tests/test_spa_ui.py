from pathlib import Path

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
SHELL = (ROOT / "app/templates/shell.html").read_text()
UNLOCK = (ROOT / "app/templates/unlock.html").read_text()
HATCH_CSS = (ROOT / "web/src/index.css").read_text()


def test_hatch_tokens_are_the_signed_in_theme() -> None:
    assert "--patina: #4ade80" in HATCH_CSS
    assert "--ink: #070a08" in HATCH_CSS
    assert "--gold: #d6b85a" in HATCH_CSS
    assert "JetBrains" not in HATCH_CSS
    assert "Inter" not in HATCH_CSS


def test_api_origin_shell_is_hatch_not_ghostty() -> None:
    assert "File Drop" in SHELL
    assert "theme.css" not in SHELL
    assert "app.js" not in SHELL
    assert 'class="scan"' not in SHELL
    assert "Skip to content" in SHELL
    assert "viewport-fit=cover" in SHELL


def test_html_shells_fit_phone_chrome(client: TestClient) -> None:
    home = client.get("/")
    assert "viewport-fit=cover" in home.text
    assert "File Drop" in home.text
    assert "viewport-fit=cover" in UNLOCK
    assert 'color-scheme" content="dark"' in UNLOCK


def test_unlock_gate_uses_hatch_not_ghostty() -> None:
    css = (ROOT / "app/static/css/unlock.css").read_text()
    assert "/static/css/unlock.css" in UNLOCK
    assert "theme.css" not in UNLOCK
    assert 'class="scan"' not in UNLOCK
    assert "Skip to content" in UNLOCK
    assert "--patina: #4ade80" in css
    assert "--ink: #070a08" in css
    assert "--paper: #c5dcc8" in css
    assert "JetBrains" not in css
    assert "min-height: 2.75rem" in css
    assert "prefers-reduced-motion" in css
    assert "unlock-card" in UNLOCK
    assert "is-dead" in UNLOCK
    assert ".unlock-stage.is-dead" in css
    assert "text-wrap: balance" in css
    assert "justify-content: center" in css
