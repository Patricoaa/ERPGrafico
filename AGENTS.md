# AGENTS.md

Common entry for every coding agent in this repository (Claude Code, OpenCode, Codex, Cursor). `CLAUDE.md` imports this file and only adds what is specific to Claude.

## How to work here

1. Match the task to a playbook in the routing table of [docs/README.md](docs/README.md) and read it before writing code.
2. Before UI work: [DESIGN.md](DESIGN.md), [component-decision-tree.md](docs/20-contracts/component-decision-tree.md) (do not reinvent components) and the semantic tokens in `frontend/app/globals.css`.
3. If no playbook matches, or the task is ambiguous or has major trade-offs, stop and ask or plan first. Planning changes no code.
4. If a document contradicts the code, say so; do not invent.
5. History (`docs/superpowers/`, `docs/50-audit/`, `docs/99-archive/`, `audit/`, `CHANGELOG.md`) is hidden from searches by `.ignore`. It is not current guidance; read it by path, or search with `rg --no-ignore-dot`, only when you need the past.

**Rule precedence:** global invariants and the rest of [GOVERNANCE.md](docs/90-governance/GOVERNANCE.md) → task playbook (`docs/30-playbooks`) → contracts (`docs/20-contracts`) → architecture and style conventions. These override each agent's own style preferences.

## Global invariants

All are mandatory. [GOVERNANCE.md](docs/90-governance/GOVERNANCE.md) holds every rule and says which ones an automatic control checks; most are not checked, so verify them yourself. These lines are copied verbatim from it (a test enforces that): change the rule there first.

- I1 · **Zero `any`** in TypeScript. Use Zod-derived types or `unknown` + type guard.
- I2 · **No raw Tailwind colors** (`bg-red-500`), no literal hex/rgb in `className`/inline style, no `white`/`black` utilities. Semantic tokens only.
- I3 · A feature never imports internals from another feature. Use the barrel `index.ts` or promote to `/shared`.
- I4 · `@/lib/api` is importable only from the data layer: `features/**/api.ts`, `features/**/api/*`, `features/**/hooks/*`, `/hooks/*` and `lib/*`. Importing only its `AUTH_*_EVENT` names is allowed anywhere.
- I5 · No `useQuery` / `useMutation` directly in components. Wrap them in a feature hook.
- I6 · **Shared components are imported via barrel only** (`@/components/shared` or `@/components/entity-view`), never the file path. Only exception: module augmentation of `@/components/entity-view/core/value-kinds` by feature value kinds.
- I7 · `StatusBadge` is the ONLY authorized status renderer.
- I8 · All shared components handle `loading` (Skeleton), `empty` (EmptyState) and `error` (toast).
- I9 · All forms use `react-hook-form` + `zodResolver`; the TS type is `z.infer` of the schema.
- I10 · Views ≤20 lines per action. Business logic goes in `services.py`.
- I11 · **Component suffix must match the surface it renders** (`Drawer`, `Modal`, `Sheet`, `Wizard`, `ClientView`, `Report`, `View`, `Form`, `Step`…). Reports with `ReportToolbar` end in `Report`, never `View`. `FormModal` and `FormDrawer` are prohibited.
- I12 · **Changing a contract (layer 20), public API, or a global invariant requires an ADR.**
- I13 · **An entity's collection presentation is declared once** with `defineEntity<T>()` in `features/<feature>/entity-view/<entity>.entity.ts` (`.tsx` only when it declares JSX). Every table, card grid, embedded list and wizard/modal batch-edit table renders it with `@/components/entity-view` (`Collection.*`, `EditableCollection`, `CollectionModes`). Layout is declared per surface (`views({ table, card })`); semantics are shared, layout is not.
- I13 · **No opaque escapes.** Specific needs are a feature value kind (module augmentation + self-registering builder, exported from the feature barrel) or a typed card section (`body: { kind: "custom" }`). Forbidden in entity-view code: `computed`, `renderCard`, inline JSX columns, `as any` / `as unknown as`, ad hoc `<table>`, and `Intl` / `toLocale*String` formatting outside the kind formatters. Core components keep ≤ 12 props.
- I13 · **The legacy presentation system is retired** (`createEntityFields` / `*Fields.ts` / `toColumns()`, `AutoEntityCard`, `DataTable` / `DataTableView`, `renderCard` / `renderCustomView`): removed on 2026-11-26 (ADR-0087, ADR-0159). Do not reintroduce it.
- I14 · **Zero N+1**: a list endpoint's query count does not grow with its rows, whatever the path (serializer, model property, manager chain). No ORM queries inside any `Serializer` or `SerializerMethodField`. A selector preloads only what the response reads, and write actions do not use its computed values. Object graphs are created in `services.py` under `@transaction.atomic`.

## Definition of done

- Frontend: `npm run type-check` and `npm run lint` pass.
- Backend: `ruff check` and `ruff format --check` pass on the files you touched.
- Tests: run at least the scope affected by the change.
- Invariants respected.
- If a contract changed, update it (and write the ADR, I12).

## Stack

Next.js 16 (App Router), TypeScript, Tailwind 4, Shadcn UI, TanStack Query, Zod, react-hook-form · Django 5 + DRF, Celery, Redis · PostgreSQL · Cloudflare R2 (MinIO in local dev). Tailwind v4 has **no** `tailwind.config.ts`: the theme is `@theme` inline in `frontend/app/globals.css`. Details: [stack-decisions.md](docs/00-context/stack-decisions.md).

## Commands

```bash
# Frontend (cd frontend)
npm run dev | build | lint | type-check
npm run test                 # or: npm run test -- <path>

# Backend
cd backend && pytest         # or one file: pytest sales/tests/test_views.py::test_create_order
ruff check .                 # lint (uvx ruff@0.17.6 if Ruff is not installed)
ruff format <archivos>       # format only what you touch
python manage.py migrate
python manage.py runserver 0.0.0.0:8100
python manage.py setup_demo_data
celery -A config worker -l INFO
celery -A config beat -l INFO --scheduler django_celery_beat.schedulers:DatabaseScheduler

# Dev stack
docker compose up -d         # Django 8100 · Next 3000 · Nginx 80 · Flower 5555
docker compose -f docker-compose.yml -f docker-compose.hybrid.yml up -d   # hybrid: then npm run dev in frontend/
```

## Dev server (always available)

The shared **dev server** is the Oracle VM (`https://dev.imprentapyp.com`); **no production environment exists for agents**.
Agents may run commands there, but MUST first confirm the Mutagen sync is active. The old home server (`pato@192.168.1.86`)
is legacy: use it only if the user asks.

- Host: `ssh oracle-stg` (Tailscale must be on) → `cd ~/erpgrafico-dev` (Mutagen mirror, **no git**). Compose project `erpgrafico-dev`.
- **Never touch** `~/erp` or the project `erpgrafico-prod` on that VM (it is **staging**), nor `oracle-prod` (production).
- Before any server command, `mutagen sync list` must show `erpgrafico-oracle … Connected: Yes`.
- If down → `mutagen project start -f mutagen-oracle.yml`; if it still cannot connect → **warn the user and stop**.
- Run app commands via `docker compose -p erpgrafico-dev exec …` (logs: `… logs`) from `~/erpgrafico-dev`.
- Playwright: `BASE_URL=https://dev.imprentapyp.com` plus the Access service token (`CF_ACCESS_CLIENT_ID/SECRET`).
- Mutagen syncs only the main checkout: edits made in a git worktree are **not** visible on the dev server.
- Full contract + troubleshooting: [remote-dev-server.md](docs/30-playbooks/remote-dev-server.md) §11.

## graphify (optional)

There is a code knowledge graph at `graphify-out/` (git-ignored; it may be missing or stale). Using it is **optional**: searching and reading the code is equally valid. A 5-task comparison found no benefit from requiring it ([graphify-comparacion.md](docs/50-audit/graphify-comparacion.md)).

- It can help with relationships: `graphify query "<question>"`, `graphify path "<A>" "<B>"`, `graphify explain "<concept>"`, `graphify affected "X"`.
- If you rely on it, run `graphify update .` first (AST only, no API cost) and confirm what it says in the code.
- When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.
- How to combine it with skills: [graph-gstack-workflow.md](docs/50-tooling/graph-gstack-workflow.md).
