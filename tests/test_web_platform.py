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
    assert "max(4rem, 12vw)" not in css
    assert "justify-content: flex-end" not in css
    assert "justify-content: center" in css
    assert "align-items: center" in css
    assert "--gold: #d6b85a" in css
    assert ".ascii-meter.is-warn" in css
    assert ".ascii-meter.is-danger" in css


def test_web_invite_route_and_gate_proxy_exist() -> None:
    app = (ROOT / "web/src/App.tsx").read_text()
    vite = (ROOT / "web/vite.config.ts").read_text()
    assert 'path="/invite/:token"' in app
    assert "InvitePage" in app
    assert 'path="/library"' in app
    library = (ROOT / "web/src/pages/LibraryPage.tsx").read_text()
    css = (ROOT / "web/src/index.css").read_text()
    assert "library-row" in library
    assert ".library-row" in css
    assert "library-empty" in library
    assert 'path="/staff"' in app
    assert '"/d"' in vite
    assert '"/files"' in vite
    people = (ROOT / "web/src/pages/PeoplePage.tsx").read_text()
    assert 'name="reset_usage"' in people
    assert 'reset_usage: data.get("reset_usage") === "on"' in people
    assert "users/export?format=json" in people
    ops = (ROOT / "web/src/pages/OpsPage.tsx").read_text()
    assert "analytics/export?format=json" in ops
    assert "garage disk" in ops
    assert '"/d/:token"' not in app
    staff = (ROOT / "web/src/pages/StaffPage.tsx").read_text()
    assert "create-admin" in staff
    assert "New admin" in staff
    wizard = (ROOT / "web/src/pages/CreateAdminPage.tsx").read_text()
    assert 'role: "superuser"' in wizard
    fsm = (ROOT / "web/src/fsm/create-admin.ts").read_text()
    assert 'type: "intent"' in fsm
    assert ".wizard-steps" in css
    assert "justify-items: center" in css
    assert ".stage-in" in css
    assert ".hub-icon" in css
    assert "HubTile" in staff


def test_web_dockerfile_builds_dist_into_static_web_server() -> None:
    dockerfile = (ROOT / "web/Dockerfile").read_text()
    assert "npm run build" in dockerfile
    assert "static-web-server" in dockerfile
    assert "nginx" not in dockerfile.lower()
