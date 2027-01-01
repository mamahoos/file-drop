# Deploy

Production does not run its own Postgres or Traefik. Those live in `infra-postgres` and `infra-traefik`. TLS is expected to terminate in front of Traefik. Both prod and the laptop Traefik overlay set `TRUST_PROXY=true` because the app sits behind a reverse proxy. Do not publish the app port on the host in those modes.

## Production SSH

- Address: `188.121.120.37`
- Client host: `survival` in `~/.ssh/config.d/10-personal.conf`
- User: `mamahoos` (root login disabled)
- Port: `52222` (not 22)
- Key: `~/.ssh/keys/mamahoos`

```bash
ssh survival
```

## On the server

1. Copy `.env.example` → `.env` and fill every secret. Set `TRAEFIK_HOST` and `BASE_URL` to the public origin. Do not commit that file.
2. Put a real 64-char hex `rpc.secret` and `admin.admin_token` in `infra/garage/garage.toml`.
3. Confirm Docker networks `infra_db_net` and `infra_proxy_net` exist.
4. `./scripts/bootstrap-db.sh`
5. `docker compose -f compose.yaml -f compose.prod.yaml up -d --build`
6. Sign in with the bootstrap developer, then mint invites. Disable or rotate the bootstrap password after first login.

## Laptop

```bash
./scripts/local-env.sh
docker compose -f compose.yaml -f compose.local.yaml up -d --build
```

Origin is `http://files.localhost` on Traefik `:80`. Postgres and Traefik are in this overlay only. Sign in with `BOOTSTRAP_USERNAME` / `BOOTSTRAP_PASSWORD` from `.env`.

## Memory

Compose caps this stack near 512MB (app 256, Garage 160, Redis 48, init 64). Postgres is out of budget because it is another stack.

## Logs

```bash
docker compose -f compose.yaml -f compose.prod.yaml logs -f app
```
