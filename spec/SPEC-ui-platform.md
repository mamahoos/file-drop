# Spec: ui-platform — V1

Status: proposed (amended: Tailwind v4 + shadcn)

Module id: `ui-platform`  
Map: `spec/capability-map.md` (approved)

## Objective

Stand up the React frontend as a **separate compose service** on the same Traefik host as FastAPI, with hatch design tokens and an API client. No product screens yet — those are `hatch-drop` / `library-ui` / `staff-ui`.

Users of this module: later UI modules, and Traefik on laptop/prod.

Success: `http://$TRAEFIK_HOST/` is the React shell (hatch tokens visible); `http://$TRAEFIK_HOST/api/...` and `/healthz` still hit FastAPI. JWT client helper exists. Vite `npm run dev` proxies `/api` to the API.

## Tech Stack

- Vite 6, React 19, TypeScript (strict)
- React Router 7
- Tailwind CSS v4 + shadcn/ui (new-york, CSS variables). Hatch tokens win: map `--ink`, `--surface`, `--paper`, `--mute`, `--line`, `--patina`, `--on-patina`, `--danger` into `@theme` / shadcn `--primary`. Do **not** keep default zinc+blue shadcn look.
- Recursive via `@fontsource` or self-hosted woff2 (not Inter)
- Lucide (shadcn default) for icons from hatch-drop onward
- Vitest + Testing Library for `web/`
- Edge HTTP is **only Traefik** — laptop `compose/traefik.yaml` (v3.3, `exposedByDefault: false`, `entrypoints=web`) and prod `infra-traefik` on `infra_proxy_net`. Pattern: [mamahoos/infra-traefik](https://github.com/mamahoos/infra-traefik) application-bootstrap labels + `security-headers@file`. **No nginx** (that is the proxy this stack already replaced).
- SPA origin container `web` is a static file server (not a reverse proxy): `ghcr.io/static-web-server/static-web-server:2` serving `web/dist` with SPA fallback, `mem_limit: 32m`. Traefik routes to it.
- FastAPI CORSMiddleware only for Vite origin (`http://127.0.0.1:5173`); production is same-origin via Traefik

## Commands

```
# web
cd web && npm ci
cd web && npm run dev          # Vite, proxy /api → VITE_API_ORIGIN or http://127.0.0.1:8000
cd web && npm test             # vitest run
cd web && npm run build        # tsc -b && vite build
cd web && npm run lint         # eslint

# api (unchanged)
poetry run pytest tests/test_compose_layout.py -q

# stack
docker compose -f compose.yaml -f compose.local.yaml up -d --build
```

## Project Structure

```
web/
  index.html
  package.json
  vite.config.ts
  tsconfig.json
  src/
    main.tsx
    App.tsx                 # router outlet + skip link
    api/client.ts           # fetch + Authorization from sessionStorage
    api/session.ts          # get/set/clear token
    styles/index.css        # Tailwind + @theme hatch tokens + shadcn layer
    components/ui/          # shadcn primitives only (button, input, …)
  Dockerfile                 # copy dist into static-web-server image
compose/web.yaml
spec/SPEC-ui-platform.md
```

Vanilla `app/static/js/app.js` **stays** until later modules replace screens. Pytest still hits FastAPI HTML. Traefik users see React at `/`.

## Code Style

Named exports, no `any`, `async` API helpers return typed JSON or throw `ApiError`. Hex lives only in `styles/index.css` `@theme`. Components use Tailwind tokens (`bg-background`, `text-primary`, `border-border`) or `var(--patina)`, never raw hex.

```ts
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = getSessionToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(path, { ...init, headers });
  if (!response.ok) throw await ApiError.from(response);
  return response.json() as Promise<T>;
}
```

## Testing Strategy

- Vitest: tokens.css contains `--ink`, `--patina`, `--paper`; `api` attaches Bearer when a token is in sessionStorage.
- Pytest `tests/test_compose_layout.py`: `compose.yaml` includes `compose/web.yaml`; Traefik app router is PathPrefix `/api` or `/healthz` or `/static`; web router is Host only with lower priority.
- No Playwright in this module.
- Existing `tests/test_spa_ui.py` remains green (FastAPI still serves `app.html`).

## Boundaries

- Always: same-origin `/api` in production; no public hostname in git; hatch tokens exact hex from the map; `prefers-reduced-motion`; shadcn `primary` === `--patina`.
- Ask first: Next.js, extra UI kits beyond shadcn, nginx, or raising `web` mem_limit above 32m.
- Never: cookies for JWT; calling the API with a hardcoded public domain; deleting the vanilla SPA in this module; new FastAPI product endpoints.

## Traefik

Follow infra-traefik bootstrap: `traefik.enable=true`, `entrypoints=web`, `traefik.docker.network` set, `middlewares=security-headers@file`.

Laptop Traefik must load a file provider with the same `security-headers` middleware as infra-traefik (today `compose/traefik.yaml` has Docker provider only — prod labels would be a no-op on laptop).

- Router `fus-api`: `Host && (PathPrefix(`/api`) || PathPrefix(`/healthz`) || PathPrefix(`/static`) || PathPrefix(`/d`) || PathPrefix(`/files`))` → `app:8000`, priority 20.
- Router `fus-web`: `Host` → `web` (`static-web-server` port 80), priority 10.
- Overlays must not restore a catch-all app router.

## Success Criteria

- [ ] `web/` builds with `npm run build`.
- [ ] `npm test` in `web/` passes.
- [ ] Compose includes `web`; local Traefik `/` is React; `/healthz` is JSON from the API.
- [ ] Documented CORS only for Vite; production needs none.
- [ ] Hatch CSS tokens match the capability map table.

## Out of Scope (Deferred)

- Login, Drop, Library, staff views (`hatch-drop`+)
- Removing `app.html` / Ghostty CSS
- OG / `/d/{token}` routing (default: still FastAPI until hatch-drop)
- Light theme

## Open Questions

None blocking. OG stays on FastAPI until `hatch-drop`.
