# Implementation Plan: ui-platform

Source spec: `spec/SPEC-ui-platform.md`

## Overview

Add a Vite + React + Tailwind v4 + shadcn frontend as compose service `web`. Traefik sends `/api`, `/healthz`, `/static`, `/d`, `/files` to FastAPI and `/` to static-web-server. Hatch tokens override shadcn defaults. FastAPI `/` is a hatch stub.

## Architecture Decisions

- Same Traefik host, path split — production is same-origin; CORS only for Vite `:5173`.
- Traefik is the only reverse proxy (infra-traefik in prod; `compose/traefik.yaml` + file middlewares on laptop). SPA origin is `static-web-server`, not nginx.
- Tailwind `@theme` is the only place hex values live; shadcn `primary` maps to `--patina`.
- FastAPI `/` serves a hatch stub so pytest stays origin-safe without Ghostty.

## Task List

### Phase 1: Compose + Traefik

- [x] Task 1: Failing compose tests for `web` include and Traefik path split
- [x] Task 2: `compose/web.yaml` (static-web-server), Traefik path split + laptop `security-headers@file`

### Checkpoint: Foundation

- [x] `poetry run pytest tests/test_compose_layout.py -q` passes
- [x] Human: Traefik rules look right before scaffolding a full Vite tree

### Phase 2: Vite app

- [x] Task 3: Scaffold `web/` (Vite React TS) with hatch shell route
- [x] Task 4: Tailwind v4 + hatch `@theme` + shadcn button
- [x] Task 5: API client + sessionStorage JWT + Vitest
- [x] Task 6: CORS for Vite origin + README/SPEC pointer

### Checkpoint: Complete

- [x] `cd web && npm test && npm run build`
- [x] `pytest tests/test_compose_layout.py tests/test_spa_ui.py`
- [x] Local compose: `/` React hatch tokens, `/healthz` JSON

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Overlay restores catch-all app router | High | Tests assert PathPrefix on app router |
| shadcn default zinc/blue leaks | Med | Token tests fail if `#2563EB` or Inter appear |
| RAM | Med | nginx alpine, 32m cap, no Node runtime |
| Dual UI (React + vanilla) | Low | Documented; vanilla removed in later modules |

## Open Questions

None. OG stays FastAPI until `hatch-drop`.
