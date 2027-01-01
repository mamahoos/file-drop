# File drop

Invite-only file host. Quotas, magic-byte MIME, own-files isolation, and download links with TTL, password, and max downloads. Storage is Garage (S3). Postgres and Traefik stay in the existing `infra-*` stacks.

[SPEC](docs/SPEC.md) is the contract. Hostnames and secrets stay in env, not git. Deploy notes: [docs/DEPLOY.md](docs/DEPLOY.md).

## Laptop

```bash
cp .env.example .env
docker compose -f compose.infra.yml -f compose.yaml -f compose.dev.yaml up -d --build
```

App on `:8000`. First empty database creates the developer from `BOOTSTRAP_USERNAME` / `BOOTSTRAP_PASSWORD`.

## Production

Copy `.env.example` → `.env`. Set `TRAEFIK_HOST`, `BASE_URL`, Postgres, Garage keys, `SECRET_KEY`, bootstrap admin. Replace placeholder hex in `infra/garage/garage.toml`. Placeholders fail closed at boot.

```bash
./scripts/bootstrap-db.sh
docker compose -f compose.infra.yml -f compose.yaml up -d --build
```

Then mint invites in the UI. No open register.

## Tests

```bash
poetry install --with dev
poetry run poe test
```

CI on every PR: ruff, pytest, lockfile pip-audit, production image build. Push to `main` publishes `ghcr.io/mamahoos/file-drop` and cuts a GitHub Release when the version in `pyproject.toml` is new.
