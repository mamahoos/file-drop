from pathlib import Path

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
CSS = (ROOT / "app/static/css/theme.css").read_text()
JS = (ROOT / "app/static/js/app.js").read_text()
APP_HTML = (ROOT / "app/templates/app.html").read_text()
UNLOCK = (ROOT / "app/templates/unlock.html").read_text()


def test_ghostty_tokens_stay_terminal_green() -> None:
    assert "--bg: #020603" in CSS
    assert "--neon: #4ed66d" in CSS
    assert "--cursor: #7cff88" in CSS
    assert "JetBrains Mono" in CSS


def test_theme_is_touch_and_motion_safe() -> None:
    assert "min-height: 2.75rem" in CSS
    assert "env(safe-area-inset-bottom)" in CSS
    assert "touch-action: manipulation" in CSS
    assert "prefers-reduced-motion" in CSS
    assert ".skip-link" in CSS
    assert "font-size: 16px" in CSS


def test_shell_has_skip_link_and_tab_current() -> None:
    assert "skip-link" in JS
    assert "Skip to content" in JS
    assert 'aria-current="page"' in JS
    assert 'aria-label="Primary"' in JS
    assert 'id="main"' in JS


def test_drop_zone_keyboard_contract() -> None:
    assert 'aria-label="Choose a file to upload"' in JS
    assert 'id === "drop"' in JS
    assert 'e.key === "Enter"' in JS
    assert 'e.key === " "' in JS


def test_html_shells_fit_phone_chrome(client: TestClient) -> None:
    home = client.get("/")
    assert "viewport-fit=cover" in home.text
    assert 'color-scheme" content="dark"' in APP_HTML
    assert "viewport-fit=cover" in UNLOCK
    assert 'color-scheme" content="dark"' in UNLOCK
