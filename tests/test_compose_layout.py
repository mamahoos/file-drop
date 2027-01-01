from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def _read(name: str) -> str:
    return (ROOT / name).read_text()


def test_compose_includes_service_modules() -> None:
    text = _read("compose.yaml")
    assert "include:" in text
    assert "compose/app.yaml" in text
    assert "compose/web.yaml" in text
    assert "compose/redis.yaml" in text
    assert "compose/garage.yaml" in text
    assert "infra_db_net" not in text
    app = _read("compose/app.yaml")
    garage = _read("compose/garage.yaml")
    assert "../.env" in app
    assert "context: .." in app
    assert "GARAGE_ADMIN_URL" in app
    assert "GARAGE_ADMIN_TOKEN" in app
    assert "../infra/garage/garage.toml" in garage
    assert "../infra/garage/init.py" in garage
    assert "python:3.13-alpine" in garage
    assert "rpc_bind_addr" in (ROOT / "infra/garage/garage.toml").read_text()
    initial = (ROOT / "app/database/migrations/versions/001_initial.py").read_text()
    invites = (
        ROOT / "app/database/migrations/versions/002_invites_and_acl.py"
    ).read_text()
    assert "postgresql.ENUM" in initial
    assert "postgresql.ENUM" in invites
    assert "create_type=False" in initial
    assert "create_type=False" in invites
    user_model = (ROOT / "app/database/models/user.py").read_text()
    assert "values_callable" in user_model


def test_local_overlay_is_files_localhost_behind_traefik() -> None:
    text = _read("compose.local.yaml")
    assert "files.localhost" in text
    assert (
        "compose/postgres.yaml" in text
        or "postgres:" in text
        or "image: postgres" in text
    )
    assert "traefik" in text.lower()
    assert "PYPI_SOURCE: pypi" in text
    assert "context: .\n" in text
    assert (
        "Host(`${TRAEFIK_HOST:-files.localhost}`)" in text or "files.localhost" in text
    )


def test_web_origin_is_static_web_server_behind_traefik_split() -> None:
    web = _read("compose/web.yaml")
    image = _read("web/Dockerfile")
    app = _read("compose/app.yaml")
    local = _read("compose.local.yaml")
    prod = _read("compose.prod.yaml")
    traefik = _read("compose/traefik.yaml")
    headers = _read("traefik/dynamic/middlewares.yml")
    assert "static-web-server" in image
    assert "nginx" not in web.lower()
    assert "nginx" not in image.lower()
    assert "mem_limit: 32m" in web
    assert "fus-web" in web
    assert "priority=10" in web or "priority: 10" in web
    assert "security-headers@file" in web
    assert "Cache-Control=no-store" in web
    assert "fus-web-nocache" in web
    assert "PathPrefix(`/api`)" in app
    assert "PathPrefix(`/healthz`)" in app
    assert "PathPrefix(`/static`)" in app
    assert "PathPrefix(`/d`)" in app
    assert "PathPrefix(`/files`)" in app
    assert "priority=20" in app or "priority: 20" in app
    assert "PathPrefix(`/api`)" in local
    assert "PathPrefix(`/api`)" in prod
    assert "Host(`${TRAEFIK_HOST" in local
    assert "Host(`${TRAEFIK_HOST" in prod
    assert "providers.file" in traefik
    assert "security-headers" in headers
    assert "frameDeny" in headers


def test_prod_overlay_joins_existing_infra_networks() -> None:
    text = _read("compose.prod.yaml")
    assert "infra_db_net" in text
    assert "infra_proxy_net" in text
    assert "security-headers@file" in text
    assert "Cache-Control=no-store" in text


def test_legacy_compose_filenames_are_gone() -> None:
    assert not (ROOT / "compose.infra.yml").exists()
    assert not (ROOT / "compose.dev.yaml").exists()


def test_compose_tree_never_embeds_public_domain() -> None:
    blobs = [
        _read("compose.yaml"),
        _read("compose.local.yaml"),
        _read("compose.prod.yaml"),
        _read("compose/app.yaml"),
        _read("compose/web.yaml"),
        _read("compose/traefik.yaml"),
        _read("README.md"),
    ]
    joined = "\n".join(blobs)
    assert "mamahoos.ir" not in joined
