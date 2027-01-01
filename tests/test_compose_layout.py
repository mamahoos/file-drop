from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def _read(name: str) -> str:
    return (ROOT / name).read_text()


def test_compose_includes_service_modules() -> None:
    text = _read("compose.yaml")
    assert "include:" in text
    assert "compose/app.yaml" in text
    assert "compose/redis.yaml" in text
    assert "compose/garage.yaml" in text
    assert "infra_db_net" not in text
    app = _read("compose/app.yaml")
    garage = _read("compose/garage.yaml")
    assert "../.env" in app
    assert "context: .." in app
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


def test_prod_overlay_joins_existing_infra_networks() -> None:
    text = _read("compose.prod.yaml")
    assert "infra_db_net" in text
    assert "infra_proxy_net" in text
    assert "security-headers@file" in text


def test_legacy_compose_filenames_are_gone() -> None:
    assert not (ROOT / "compose.infra.yml").exists()
    assert not (ROOT / "compose.dev.yaml").exists()


def test_compose_tree_never_embeds_public_domain() -> None:
    blobs = [
        _read("compose.yaml"),
        _read("compose.local.yaml"),
        _read("compose.prod.yaml"),
        _read("compose/app.yaml"),
        _read("README.md"),
    ]
    joined = "\n".join(blobs)
    assert "mamahoos.ir" not in joined
