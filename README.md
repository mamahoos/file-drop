# File drop

Invite-only origin for files you meant to share. Hatch React UI behind Traefik, Garage S3, quotas, sniffed MIME, own-files isolation, and download links with TTL, password, and max downloads.

[SPEC](docs/SPEC.md) is the product contract. The UI fork lives in [spec/capability-map.md](spec/capability-map.md). Hostnames and secrets stay in env, not git. Image: `ghcr.io/mamahoos/file-drop`.

## Laptop

```bash
chmod +x scripts/local-env.sh
./scripts/local-env.sh
docker compose -f compose.yaml -f compose.local.yaml up -d --build
```

Open [http://files.localhost](http://files.localhost). Bootstrap user is `admin`; the password is printed once when `.env` is created.

`files.localhost` should resolve to `127.0.0.1`. If it does not:

```bash
getent hosts files.localhost
# if empty:
echo '127.0.0.1 files.localhost' | sudo tee -a /etc/hosts
```

Stop:

```bash
docker compose -f compose.yaml -f compose.local.yaml down
```

## Compose

One service per file under `compose/`. Overlays pick the edge and the database.

| File | What it is |
|------|------------|
| `compose.yaml` | App + web + Redis + Garage on `fus_internal` |
| `compose/web.yaml` | Vite build served by static-web-server |
| `compose/app.yaml` | FastAPI image, healthcheck, Traefik labels |
| `compose/redis.yaml` | Redis 32MB LRU |
| `compose/garage.yaml` | Single-node Garage + init (1G layout) |
| `compose/postgres.yaml` | Laptop Postgres |
| `compose/traefik.yaml` | Laptop Traefik on `:80` |
| `compose.local.yaml` | Postgres + Traefik, `http://files.localhost` |
| `compose.prod.yaml` | Join existing `infra-postgres` + `infra-traefik` |

```text
compose.yaml ─┬─ compose.local.yaml  →  laptop
              └─ compose.prod.yaml   →  server
```

## Production

Copy `.env.example` → `.env`. Set `TRAEFIK_HOST`, `BASE_URL`, Postgres, Garage keys, `SECRET_KEY`, bootstrap admin. Replace placeholder hex in `infra/garage/garage.toml`. Placeholders fail closed at boot.

```bash
./scripts/bootstrap-db.sh
docker compose -f compose.yaml -f compose.prod.yaml up -d --build
```

Mint invites in the UI. No open register. Notes: [docs/DEPLOY.md](docs/DEPLOY.md).

## Tests

```bash
poetry install --with dev
poetry run poe test
```

CI on every PR: ruff, pytest, lockfile pip-audit, production image build. Push to `main` publishes `ghcr.io/mamahoos/file-drop` and cuts a GitHub Release when the version in `pyproject.toml` is new.
