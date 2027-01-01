# Tasks: ui-platform

## Task 1: Failing compose tests for web + Traefik split

**Description:** Extend `tests/test_compose_layout.py` so compose must include `compose/web.yaml` and app Traefik rules must be PathPrefix `/api`|`/healthz`|`/static`, not a Host-only catch-all.

**Acceptance criteria:**
- [x] Tests fail on current compose (RED)
- [x] No public domain strings in new assertions

**Verification:**
- [x] `poetry run pytest tests/test_compose_layout.py -q` fails on the new asserts only

**Dependencies:** None

**Files likely touched:**
- `tests/test_compose_layout.py`

**Estimated scope:** S

## Task 2: compose/web.yaml + Traefik labels

**Description:** Add `web` as static-web-server (SPA origin, not a proxy). Split Traefik routers. Laptop Traefik gets a file provider with `security-headers` matching infra-traefik. Overlays must not restore a catch-all app router. Placeholder `index.html` until Task 3.

**Acceptance criteria:**
- [x] `compose.yaml` includes `compose/web.yaml`
- [x] App router priority 20 path prefixes; web router Host priority 10
- [x] `mem_limit: 32m` on web
- [x] Task 1 tests pass

**Verification:**
- [ ] `poetry run pytest tests/test_compose_layout.py -q`

**Dependencies:** Task 1

**Files likely touched:**
- `compose.yaml`
- `compose/web.yaml`
- `compose/app.yaml`
- `compose.local.yaml`
- `compose.prod.yaml`
- `web/Dockerfile` (placeholder static-web-server)
- `compose/traefik.yaml`
- `traefik/dynamic/middlewares.yml` (or equivalent path)

**Estimated scope:** M

## Checkpoint: After Tasks 1–2

- [x] Compose tests pass
- [ ] Review Traefik split before Vite scaffold

## Task 3: Scaffold Vite React TS in web/

**Description:** Replace placeholder with Vite React TypeScript app: skip link, router outlet, hatch background using CSS variables (tokens wired in Task 4).

**Acceptance criteria:**
- [x] `npm run build` succeeds
- [x] `/` document title File Drop
- [x] English copy only

**Verification:**
- [x] `cd web && npm run build`

**Dependencies:** Task 2

**Files likely touched:**
- `web/package.json`
- `web/vite.config.ts`
- `web/src/main.tsx`
- `web/src/App.tsx`
- `web/index.html`

**Estimated scope:** M

## Task 4: Tailwind v4 + hatch theme + shadcn button

**Description:** Add Tailwind v4 and shadcn (new-york). Hex only in CSS `@theme`. `primary` = `--patina` `#3D9B8F`. Recursive font. No Inter, no `#2563EB`.

**Acceptance criteria:**
- [ ] Vitest (or pytest reading CSS) asserts hatch hex present and Inter/`#2563EB` absent
- [ ] One shadcn Button renders in the shell (not a product screen)

**Verification:**
- [ ] `cd web && npm test`

**Dependencies:** Task 3

**Files likely touched:**
- `web/src/styles/index.css`
- `web/src/components/ui/button.tsx`
- `web/components.json`
- `web/src/App.tsx`

**Estimated scope:** M

## Task 5: API client + session JWT + Vitest

**Description:** `api()` fetch wrapper attaches `Authorization` from sessionStorage. Vite proxy `/api` and `/healthz` to the API origin.

**Acceptance criteria:**
- [ ] Test: with token, request has Bearer
- [ ] Test: without token, no Authorization header
- [ ] `vite.config.ts` proxy `/api`, `/healthz`

**Verification:**
- [ ] `cd web && npm test`

**Dependencies:** Task 3

**Files likely touched:**
- `web/src/api/client.ts`
- `web/src/api/session.ts`
- `web/src/api/client.test.ts`
- `web/vite.config.ts`

**Estimated scope:** M

## Task 6: CORS for Vite + docs pointer

**Description:** CORSMiddleware allow `http://127.0.0.1:5173` and `http://localhost:5173` with Authorization header. README/SPEC note two services and hatch tokens. Do not put public domain in git.

**Acceptance criteria:**
- [ ] Pytest for CORS allowlist exists
- [ ] `docs/SPEC.md` Theme row still Ghostty until hatch-drop ships; pointer to `spec/` for the fork

**Verification:**
- [ ] `poetry run pytest tests/test_compose_layout.py tests/test_spa_ui.py` plus new CORS test

**Dependencies:** Task 5

**Files likely touched:**
- `app/core/app.py`
- `tests/test_cors.py`
- `README.md`
- `docs/SPEC.md`

**Estimated scope:** M

## Checkpoint: ui-platform complete

- [ ] `cd web && npm test && npm run build`
- [ ] pytest compose + spa + cors
- [ ] Browser: files.localhost `/` React, `/healthz` JSON
