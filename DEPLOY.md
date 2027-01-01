# Deploy

This app does not run its own Postgres or Traefik. Those live in `infra-postgres` and `infra-traefik`. TLS is expected to terminate in front of Traefik. Prod compose sets `TRUST_PROXY=true`; the laptop overlay sets it false so spoofed `X-Forwarded-For` cannot drive IP blocks.

## On the server

1. Copy `.env.example` → `.env` and fill every secret. Set `TRAEFIK_HOST` and `BASE_URL` to the public origin. Do not commit that file.
2. Put a real 64-char hex `rpc.secret` and `admin.admin_token` in `infra/garage/garage.toml`.
3. Confirm Docker networks `infra_db_net` and `infra_proxy_net` exist.
4. `./scripts/bootstrap-db.sh`
5. `docker compose -f compose.infra.yml -f compose.yaml up -d --build`
6. Sign in with the bootstrap developer, then mint invites. Disable or rotate the bootstrap password after first login.

## Memory

Compose caps this stack near 512MB (app 256, Garage 160, Redis 48, init 64). Postgres is out of budget because it is another stack.

## Logs

```bash
docker compose -f compose.infra.yml -f compose.yaml logs -f app
```
