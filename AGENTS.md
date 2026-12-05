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
- I4 · `@/lib/api` is importable only from `features/*/api/*`, `features/*/hooks/*` and `/hooks/*`.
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

There is one shared **remote dev server**; **no production environment exists yet**. Agents may run
commands there, but MUST first confirm the Mutagen sync is active.

- Host: `ssh pato@192.168.1.86` → `cd ERPGrafico` (`/home/pato/ERPGrafico`; Mutagen mirror, **no git**).
- App: `http://192.168.1.86` (nginx) / `http://192.168.1.86:3000` (frontend).
- Before any server command, `mutagen sync list` must show `erpgrafico-sync … Connected: Yes`.
- If down → `mutagen project start`; if it still cannot connect → **warn the user and stop**.
- Run app commands via `docker compose exec` from `~/ERPGrafico`.
- Full contract + troubleshooting: [remote-dev-server.md](docs/30-playbooks/remote-dev-server.md).

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).

## gstack skills + graph

The full skill-routing table lives in ~/.config/opencode/AGENTS.md (invoke skills by name via the `skill` tool). The playbook at docs/50-tooling/graph-gstack-workflow.md documents how to combine the graph with those skills.

Rules:
- For a codebase question, start with the graph (`graphify query/path/explain`) before grepping.
- Identify problems: `graphify god-nodes` + the Suggested Questions section of GRAPH_REPORT.md, then score with the `health` skill.
- Architecture challenges: derive communities/cohesion/surprising connections from the graph, then validate with `plan-eng-review`.
- Bug reports: use the `investigate` skill (root cause first, fixes never without it); use the graph for context on the failing symbol.
- Before merging: `graphify affected "X"` for blast radius, then `review` on the diff.
- Functional QA of the app: `qa` (or `qa-only` for report-only).
- Diagram any graph finding with `archify` / `diagram` when the user asks for a visual.
