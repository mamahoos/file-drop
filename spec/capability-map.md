# Capability Map: Hatch SPA

Status: approved

Parent contract: `docs/SPEC.md`. After this initiative ships, Theme / Motion / SPA delivery in that file are updated. Until then this map plus per-module specs are the UI source of truth.

## Objective

Replace the vanilla Ghostty HTML SPA with a **Vite + React** frontend that runs as its **own compose service**, talks to FastAPI over HTTP, and looks like a **parcel hatch** — not a 2004 form dump and not a light-blue SaaS clone.

## Locked in interview (2026-01-02)

| Topic | Choice |
|--------|--------|
| Pain | Looks like 20-year-old HTML; not a modern complete product |
| Stack | Vite + React SPA (not Next.js; RAM) |
| Delivery | Frontend and API are **two containers**, one Traefik host |
| Visual | Hatch direction (agent pick). Design-system raw output (Inter + `#2563EB` light Flat SaaS) is **rejected** |

## Not microservices

Two processes: `app` (FastAPI/API) and `web` (static React). Shared Redis/Postgres/Garage stay as they are. No extra BFF, no SSR Node in production.

## Visual contract (hatch)

Subject: invite-only file drop. The first thing you see is the **hatch** (drop zone), not a KPI strip.

| Token | Value | Role |
|--------|--------|------|
| `--ink` | `#070A08` | Page background (near-black with green, terminal glass) |
| `--surface` | `#101510` | Panels |
| `--paper` | `#C5DCC8` | Primary text (phosphor, not warm paper) |
| `--mute` | `#6F8F74` | Secondary text |
| `--line` | `#1C2A1E` | Borders |
| `--patina` | `#4ADE80` | Accent / primary action / focus |
| `--on-patina` | `#05140A` | Text on accent |
| `--danger` | `#F07167` | Errors / revoke |
| Font | Recursive (variable) | Sans for UI; mono axis for tokens, hashes, share URLs |
| Radius | 4px controls, 8px hatch | Tight; no `rounded-2xl` kit |
| Motion | 150–200ms opacity/transform only | `prefers-reduced-motion: reduce` skips; no scroll-stagger library |
| Icons | SVG (Lucide), never emoji | |

**Reject:** Ghostty CRT/scanline, Inter, purple/indigo, cream+terracotta, acid-green-on-black, marketing hero, equal card grids, KPI-first app shell on Drop.

Layout: mobile-first. Drop is a full-width hatch. Library is a list (not a Drive icon grid). Desktop: content column ~40rem, not a 3-column dashboard. Bottom nav ≤5 tabs stays.

Copy: English, sentence case, verbs that say what happens (`Drop file`, `Copy link`, `Sign in`).

## Assumptions (correct now)

1. JWT stays memory + `sessionStorage`; CORS credentials not cookies.
2. Public share `/d/{token}` moves into the React app; FastAPI keeps JSON + file bytes + OG meta if still required for crawlers.
3. UI language stays English.
4. No new backend product features in this initiative (quotas, MIME, invites unchanged).
5. Vanilla Ghostty `app.js` / `theme.css` are gone. FastAPI `/` is a hatch stub; Traefik `/` is React.
6. RAM: `web` is nginx serving static files (~16–32MB), not `vite preview`.

## Modules

| Module id | Responsibility | Depends on |
|-----------|----------------|------------|
| ui-platform | `web/` Vite React TS, design tokens, router, API client, CORS on API, `compose/web.yaml`, Traefik path split, FastAPI no longer serves the authenticated SPA | — |
| hatch-drop | Sign in, invite redeem, Drop hatch (hero), public unlock `/d/:token` | ui-platform |
| library-ui | Library list, link panel (TTL, password, max downloads, copy, revoke) | ui-platform, hatch-drop |
| staff-ui | People, invites, analytics, settings — same API, hatch visual language | ui-platform, library-ui |

Build order: `ui-platform` → `hatch-drop` → `library-ui` → `staff-ui`

## Success (initiative)

- Guest and signed-in flows work in the React app behind the same `TRAEFIK_HOST`.
- Drop, Library, People, Invites, Analytics, Settings, unlock match current API behavior.
- Contrast ≥ 4.5:1; 44px targets; skip link; `aria-current`; visible focus; no horizontal scroll at 320px.
- Hatch token tests replace Ghostty theme tests.

## Out of scope (deferred)

- Next.js / SSR / React Server Components
- Extra microservices or a BFF
- Light-mode theme
- Rewriting FastAPI domain logic
- Persian UI copy

## Locked after ship

- OG HTML for `/d/{token}` stays on FastAPI (`unlock.html` + `unlock.css`). Traefik `/d` is `fus-api` so crawlers get `og:*` without executing JS. React does not duplicate the public gate.
- Traefik split: `/api`, `/healthz`, `/static`, `/d`, `/files` → app; everything else → `web`.
