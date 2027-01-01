# Fast Upload Service — Product spec

This document is the contract for backend, UI, and compose. Do not skip UI for a listed control. Hostnames and public URLs live in environment variables, never in git.

## Locked decisions

| Topic | Choice |
|--------|--------|
| Object storage | Garage (Rust, S3 API), single-node in this stack |
| Postgres | Existing `infra-postgres` on `infra_db_net` — not bundled in prod |
| Edge | Existing `infra-traefik` on `infra_proxy_net`; origin HTTP |
| TLS | Terminated in front of Traefik (CDN / outer proxy) |
| Signup | Admin-created invites only (no open register) |
| Uploader controls | Byte + count quota, MIME allowlist, own-files isolation, link TTL / password / max downloads |
| UI language | English |
| Theme | Ghostty Green in the legacy FastAPI SPA; hatch React fork in `spec/capability-map.md` |
| Motion | Restrained Ghostty-like (tab gold, hover neon, short view ripple). No crawl, no endless shimmer |
| RAM budget (this stack) | ~512MB for app + Redis + Garage (Postgres/Traefik are other stacks) |
| Garage layout | Single node, 1G assigned capacity |
| CDN | Cache static assets; Range on downloads; no cookies on public download path |

## Compose modules

Project name `fus`. Core file `compose.yaml` includes `compose/redis.yaml`, `compose/garage.yaml`, and `compose/app.yaml` on `fus_internal`. App waits for Redis healthy, Garage healthy, and `garage-init` completed. Traefik host comes from `TRAEFIK_HOST` (laptop default `files.localhost`).

Overlays are mutually exclusive:

```bash
docker compose -f compose.yaml -f compose.local.yaml up -d   # Postgres + Traefik, http://files.localhost
docker compose -f compose.yaml -f compose.prod.yaml up -d    # join infra_db_net + infra_proxy_net
```

Prod does not bundle Postgres or Traefik. Laptop overlay may. Public hostnames still stay in env, not git.

App database: `scripts/bootstrap-db.sh` against `infra-postgres` (role + database owned by the app). Secrets only from env.

## Roles

| Role | Meaning |
|------|---------|
| `developer` | God mode: settings, storage, invites, all files |
| `superuser` | Admin: users, invites, analytics, all files |
| `user` | Upload/list/delete **own** files only; create links on own files |

First empty database: create `developer` from `BOOTSTRAP_USERNAME` / `BOOTSTRAP_PASSWORD` at startup. Never expose register.

## Auth & invites — UI required

- Login: username + password, Ghostty block caret on focus, error inline (not alert).
- `GET /api/auth/me` includes origin policy for the SPA: `allow_uploads`, `max_file_size_bytes`, and `effective_mime_types` (personal list, else global). Empty effective list is fail-closed for ordinary uploaders. Staff still bypass MIME on the server.
- Invite accept (`/invite/{token}`): username, password, show remaining quota/MIME of the invite **before** submit.
- Admin **Invites**: create invite with role, quotas, MIME chips, expiry (hours presets or `datetime-local` / `expires_at`); copy relative invite URL; revoke unused; show used-by. Staff can download CSV/JSON (path, not a separate token column).
- Admin **People**: list, disable, edit quotas/MIME, reset usage. Never show password hashes. Staff can download CSV/JSON (no hashes).
- Admin **Ops**: usage (files, bytes, downloads, roles, quota pressure, link states), invite funnel (minted / open / used / revoked / expired), top files by downloads. Staff-only. No secrets, tokens, or hashes. Staff can download the snapshot CSV/JSON (`GET /api/admin/analytics/export`).
- Admin **Ops / abuse** (read-only): live Redis IP blocks from 429s (`blocked_ip:{ip}` TTL), limiter policy (`100/minute`, 1h block). No unblock, no mute, no edit.
- Admin **Ops / audit** (read-only): recent staff and auth events (login, invite mint/revoke/accept, user updates, upload/delete/revoke). No passwords, tokens, or file bytes. Staff can download CSV or JSON (`GET /api/admin/audit/export`).
- Developer **Settings**: edit global `mime_allowlist` (chips), `allow_uploads` (kills all uploads, including staff), and `max_file_size_bytes` (1 KB–1 GB, applies to staff). Empty MIME list = fail-closed for ordinary uploaders. Superusers cannot change settings.
- **No account deletion.** Disable only. Files and download links stay. Disabled users cannot log in or upload; existing public links keep working. You cannot disable yourself.

## Quotas — UI required

- Per-user `upload_quota_bytes` and `upload_quota_count` (`null` = unlimited; admins unlimited).
- Dashboard meter: used / cap, gold when >80%, red when blocked.
- Upload form refuses before the request if the file would exceed quota, the global max size, MIME, or `allow_uploads=false`; server still enforces.
- Drop shows **real upload progress** (bytes sent / total, plus percent) in the zone. One file at a time. Folders, empty drops, extra files, MIME, and quota fail inline — not an alert. Progress updates the meter in place (no full re-render per tick).

## MIME allowlist — UI required

- Per-user list + global default setting `mime_allowlist`.
- Empty user list inherits global. Empty global = deny all except developer (fail closed).
- Stored type is sniffed from magic bytes (not `Content-Type` or filename). Staff still bypass the allowlist; the sniffed type is still stored.
- Upload dropzone lists allowed types; rejected type gets a calm inline reason.

## Own files — UI required

- `GET /api/files` returns the caller's files; staff can pass `?all=1` (library cards then show `uploader_username`).
- Delete and link management 404 for others' files (no existence leak).
- Library is a card grid (one column on phone, two on desktop), with filter, empty/error states, two-step delete, and a Links panel on the selected file.

## Download links — UI required

Each file has a **Links** panel (not a toast with a raw URL only):

- Expiry (datetime-local + presets: 1h / 1d / 7d / never)
- Max downloads
- Optional password (create-only; never re-display)
- Active / revoke
- Copy button (path `/d/{token}` on the current origin); passworded public page is a dedicated unlock screen (`/d/{token}`)
- Drop mints the first link with 1h / 1d / 7d / never, max-download presets, optional write-once password; extra links from Library → Links

Public download: no auth cookies. Password POST is form or JSON. Gate HTML (`/d/{token}`) is `private, no-store` and shows expired/revoked/exhausted instead of a JSON 404. File bytes: `private, no-store` when passworded **or** `max_downloads` is set (so the counter stays honest); otherwise `public, max-age=60, s-maxage=300` plus `Accept-Ranges: bytes` for the CDN.

Share / Open Graph: `/d/{token}` is the share URL. Meta tags (`og:title`, `og:description`, `og:image` → `/static/og.png`) describe filename, size, remaining, and whether a password is required. **Never embed file bytes** in the share page. `robots` / `X-Robots-Tag` are `noindex, nofollow`. No public hostname in the image asset.

## Storage

- `STORAGE_BACKEND=s3` in prod (Garage). Tests use `local`.
- Object key is random; original filename only in DB.
- Stream download with `Range` support (`206`, `Content-Range`). A `max_downloads` counter increments on the first byte (`Range` start 0 or a full GET); follow-on ranges may finish that counted download after the cap. Invalid ranges return `416`.

## Security (non-negotiable)

- No public domain, IPs, or live secrets in the repo
- Invite-only signup
- JWT in `Authorization` (memory + sessionStorage for SPA; not a download cookie). Sign out clears both. Public download never reads this token.
- Rate limit + IP block remain
- Traefik `security-headers@file`
- Trust `X-Forwarded-*` only behind the proxy (`TRUST_PROXY=true` in prod compose; spoofed `X-Forwarded-For` is ignored when it is off)
- Passwords: bcrypt (12 rounds); invite tokens `token_urlsafe(32)`
- Open `/api/auth/register` removed

## UI / UX system

Tokens (Ghostty Green):

| Token | Hex |
|-------|-----|
| bg | `#020603` |
| surface | `#07100A` |
| surface-hover | `#0B1A0E` |
| surface-active | `#0C1D10` |
| fg | `#B8E8BC` |
| muted | `#729B78` |
| neon | `#4ED66D` |
| cursor | `#7CFF88` |
| gold | `#D6B85A` |
| gold-muted | `#89763A` |
| split | `#453B1D` |
| red | `#D65C5C` |

- Font: `ui-monospace, "JetBrains Mono", "Cascadia Code", monospace` (no third-party font CDN).
- Tabs: muted surface; **selected = gold border + soft gold glow**; hover = neon (never the same).
- Motion: 180–280ms transform/opacity; `prefers-reduced-motion: reduce` disables.
- Responsive: sidebar becomes a bottom tab bar &lt; 720px.
- Unique: phosphor terminal chrome, gold “you are here”, neon hover — not a generic dashboard template.

## CDN / cache

- `/static/*`: `public, max-age=86400, stale-while-revalidate=604800`
- HTML shells: `no-store`
- Health: `GET /healthz` unauthenticated. Pings Redis and storage (Garage `HeadBucket` when `STORAGE_BACKEND=s3`, local upload dir when `local`). **200** only if both are up; **503** if either is down. Body: `status`, `redis.ok` / `latency_ms`, `storage.ok` / `backend` / `latency_ms`. No endpoints, hostnames, or secrets. IP-block middleware skips this path. Ops shows the same snapshot.

## Out of scope (later ticks)

- OIDC / magic links
- IP allowlists for upload
- Multi-node Garage
- Audit export / long retention / tamper-evident store
