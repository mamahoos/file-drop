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
