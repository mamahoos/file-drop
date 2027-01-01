# Fast Upload Service

Invite-only file transfer with quotas, MIME allowlists, signed-style download links, and a Ghostty-green UI. Storage is Garage (S3). Postgres and Traefik come from the existing `infra-*` stacks.

See [SPEC.md](SPEC.md) for product rules. Do not commit real hostnames or secrets.

## Stack

```
compose.infra.yml   Redis + Garage (this repo)
compose.yaml        FastAPI app → infra_db_net + infra_proxy_net
infra-postgres      existing, internal network
infra-traefik       existing, origin HTTP (TLS in front / CDN)
```

## Production

1. Copy `.env.example` to `.env` on the server. Set `TRAEFIK_HOST`, `BASE_URL`, Postgres role, Garage keys, `SECRET_KEY`, bootstrap admin.
2. Replace the placeholder hex values in `infra/garage/garage.toml`.
3. Create the app database: `./scripts/bootstrap-db.sh`
4. Bring the stack up:

```bash
docker compose -f compose.infra.yml -f compose.yaml up -d --build
```

First empty database creates the developer from `BOOTSTRAP_USERNAME` / `BOOTSTRAP_PASSWORD`. After that, mint invites in the UI.

## Laptop

```bash
cp .env.example .env
docker compose -f compose.infra.yml -f compose.yaml -f compose.dev.yaml up -d --build
```

`compose.dev.yaml` adds a local Postgres and publishes `:8000`.

## Tests

```bash
poetry install --with dev
poetry run ruff check app tests
poetry run ruff format --check app tests
poetry run poe test
```

GitHub Actions (`CI`) runs the same gates on every pull request and on `main`.
