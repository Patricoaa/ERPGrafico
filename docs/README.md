---
status: active
owner: core-team
last_review: 2026-06-19
---

# ERPGrafico — Documentation Router

> Punto de entrada único para modelos agentivos y humanos. Encuentra tu objetivo en la tabla, salta al playbook. No saltes los pre-requisitos.

## How to use this documentation

1. **Identify intent** in the Task Routing table below.
2. **Read preconditions** listed in the target playbook frontmatter.
3. **Execute steps** in order. Do not skip validation.
4. **Stop and ask** if a precondition contradicts current code — never invent.

## Layer map

| Layer | Folder | Purpose | When to read |
|-------|--------|---------|--------------|
| 00 | `00-context/` | What project is, domain vocabulary, stack | First contact with repo |
| 00 (design) | `../DESIGN.md` | Consolidated design source of truth (concept, principles, contract map) | Any UI/design decision |
| 10 | `10-architecture/` | How pieces fit together, ADRs | Before structural change |
| 20 | `20-contracts/` | Public APIs (components, hooks, endpoints, state, **entity identity**) | Before consuming or exposing API |
| 30 | `30-playbooks/` | Step-by-step recipes for common tasks | Every implementation task |
| 40 | `40-quality/` | Testing, security, observability, performance, CI/CD | Cross-cutting concerns |
| 50 | `50-audit/` | Major refactor audits and roadmaps | Before launching multi-sprint refactor |
| 90 | `90-governance/` | Rules, policies, decision records | Before proposing deviation |

## Task Routing — intent → playbook

| Intent / Trigger phrases | Playbook | Layer |
|--------------------------|----------|-------|
| “design system”, “UI decision”, “design principles”, “concepto visual” | [DESIGN.md](../DESIGN.md) | 00 |
| “first contact”, “project overview”, “qué es ERPGrafico” | [project-overview.md](00-context/project-overview.md) | 00 |
| “stack”, “why this library”, “tech decisions” | [stack-decisions.md](00-context/stack-decisions.md) | 00 |
| “system diagram”, “runtime topology”, “request lifecycle”, “trust boundaries” | [system-diagram.md](10-architecture/system-diagram.md) | 10 |
| “data flow”, “cache invalidation”, “error propagation” | [data-flow.md](10-architecture/data-flow.md) | 10 |
| “badge”, “chip”, “pill”, “tag”, “etiqueta” | [component-chip.md](20-contracts/component-chip.md) | 20 |
| “loading state”, “skeleton”, “refetch CLS”, “loading.tsx” | [component-skeleton.md](20-contracts/component-skeleton.md) | 20 |
| “panel derecho de resumen”, “carrito POS”, “lista calculadora”, “SummaryPanel”, “continuar en otro equipo” | [component-summary-panel.md](20-contracts/component-summary-panel.md) | 20 |
| “settings panel”, “config section”, “panel de ajustes” | [add-settings-panel.md](30-playbooks/add-settings-panel.md) | 30 |
| “TypeScript error”, “type error”, “escape hatch” | [resolve-type-errors.md](30-playbooks/resolve-type-errors.md) | 30 |
| “new feature”, “add module”, “create entity CRUD” | [add-feature.md](30-playbooks/add-feature.md) | 30 |
| “new endpoint”, “expose API”, “REST route” | [add-endpoint.md](30-playbooks/add-endpoint.md) | 30 |
| “shared component”, “promote to /shared”, “reusable UI” | [add-shared-component.md](30-playbooks/add-shared-component.md) | 30 |
| “modify schema”, “add field”, “change Zod”, “alter form” | [modify-schema.md](30-playbooks/modify-schema.md) | 30 |
| “migration”, “alter table”, “new model” | [add-migration.md](30-playbooks/add-migration.md) | 30 |
| “Celery task”, “background job”, “scheduled” | [add-background-task.md](30-playbooks/add-background-task.md) | 30 |
| “bug”, “failing test”, “unexpected behavior”, “Celery task missing” | [debug-workflow.md](30-playbooks/debug-workflow.md) | 30 |
| “refactor”, “extract”, “rename” | [refactor-workflow.md](30-playbooks/refactor-workflow.md) | 30 |
| “deprecate”, “remove feature”, “sunset” | [deprecate-feature.md](30-playbooks/deprecate-feature.md) | 30 |
| “file upload”, “attachment”, “FileField”, “MinIO”, “document” | [add-file-upload.md](30-playbooks/add-file-upload.md) | 30 |
| “permission”, “role”, “access control”, “RBAC”, “guard” | [add-role-permission.md](30-playbooks/add-role-permission.md) | 30 |
| “config entity”, “settings singleton”, “datos maestros”, “master data”, “catalog permission”, “manage-only”, “clasificar modelo” | [permission-config-entities.md](20-contracts/permission-config-entities.md) + [ADR-0116](10-architecture/adr/0116-config-catalog-manage-only.md) | 20 |
| “selector”, “N+1”, “select_related”, “prefetch_related”, “slow query” | [add-selector.md](30-playbooks/add-selector.md) | 30 |
| “dev server”, “servidor de desarrollo/remoto”, “ssh development”, “mutagen”, “correr tests en el servidor”, “QA local”, “levantar entorno”, “logs del servidor” | [remote-dev-server.md](30-playbooks/remote-dev-server.md) | 30 |
| “pytest local”, “batería backend”, “fallas solo en local”, “ModuleNotFoundError en tests”, “weasyprint”, “correr tests como el CI” | [run-backend-tests-local.md](30-playbooks/run-backend-tests-local.md) | 30 |
| “staging”, “entorno de pruebas”, “oracle”, “vm de pruebas”, “cloudflare tunnel”, “cloudflare access”, “autodeploy”, “despliegue automático”, “ghcr”, “STG_API_URL”, “nuevo servidor”, “error 1033” | [deploy-oracle-vm.md](30-playbooks/deploy-oracle-vm.md) | 30 |
| “what is X”, “domain term”, “glossary” | [domain-glossary.md](00-context/domain-glossary.md) | 00 |
| “architecture”, “folder structure”, “where does X go” | [frontend-fsd.md](10-architecture/frontend-fsd.md) / [backend-apps.md](10-architecture/backend-apps.md) | 10 |
| “which component”, “component decision”, “what to use” | [component-decision-tree.md](20-contracts/component-decision-tree.md) | 20 |
| “component API”, “prop signature”, “StatusBadge usage” | [component-contracts.md](20-contracts/component-contracts.md) | 20 |
| “tabla de entidad”, “card de entidad”, “columnas”, “lista embebida”, “tipo de valor”, “value kind”, “defineEntity”, “entity-view”, “Collection”, “EditableCollection”, “dar de alta la presentación de una entidad” | [component-entity-view.md](20-contracts/component-entity-view.md) | 20 |
| “barra de búsqueda”, “filtros”, “ordenar”, “agrupar”, “vistas predefinidas”, “toolbar de colección”, “analítica en modal”, “exportar lista”, “`entity.query`”, “facetas” | [component-collection-toolbar.md](20-contracts/component-collection-toolbar.md) | 20 |
| “pestaña de registro”, “abrir registro desde una fila”, “`openEntity`”, “`?selected` como enlace profundo”, “liquidación abierta desde el registro” | [component-entity-drawers.md](20-contracts/component-entity-drawers.md) + [ADR-0152](10-architecture/adr/0152-pestanas-de-registro-multiples-por-entidad.md) | 20/10 |
| “presupuesto”, “lista de presupuestos”, “versus presupuestario”, “ejecución presupuestaria”, “exportar CSV del informe” | [component-collection-toolbar.md](20-contracts/component-collection-toolbar.md) + [component-entity-view.md](20-contracts/component-entity-view.md) + [export-formats.md](20-contracts/export-formats.md) + [ADR-0158](10-architecture/adr/0158-barra-de-coleccion-unificada.md) | 20/10 |
| “Drawer API”, “drawer contract”, “BaseDrawer”, “cómo usar Drawer”, “tamaño de drawer”, “formDrawerWidth” | [component-drawer.md](20-contracts/component-drawer.md) | 20 |
| “adjuntar”, “attachment field”, “AttachmentField”, “adjuntos de Nextcloud”, “referencia a entidad” | [component-attachment-field.md](20-contracts/component-attachment-field.md) + [ADR-0226](10-architecture/adr/0226-consumidor-unico-de-adjuntos.md) | 20 |
| “selector component”, “entity search”, “combobox”, “AccountSelector” | [component-selectors.md](20-contracts/component-selectors.md) | 20 |
| “module layout”, “navigation pattern”, “dynamic header”, “module tabs” | [module-layout-navigation.md](20-contracts/module-layout-navigation.md) | 20 |
| “form size”, “form pattern”, “when to use tabs”, “wizard vs form”, “form surface”, “form layout” | [component-form-patterns.md](20-contracts/component-form-patterns.md) | 20 |
| “edit modal”, “list edit”, “?selected param”, “open modal from search”, “detail from search” | [list-modal-edit-pattern.md](20-contracts/list-modal-edit-pattern.md) | 20 |
| “hook signature”, “return shape” | [hook-contracts.md](20-contracts/hook-contracts.md) | 20 |
| “pagination”, “page_size”, “count next previous”, “manualPagination”, “DataTable footer mal cuenta”, “lista truncada a 50”, “Page<T>”, “envoltorio DRF” | [pagination-contract.md](20-contracts/pagination-contract.md) | 20 |
| “entity state”, “status values” | [state-map.md](20-contracts/state-map.md) | 20 |
| “testing strategy”, “coverage”, “fixtures” | [testing.md](40-quality/testing.md) | 40 |
| “auth”, “permissions”, “injection”, “security review” | [security.md](40-quality/security.md) | 40 |
| “logs”, “metrics”, “traces”, “alerting” | [observability.md](40-quality/observability.md) | 40 |
| “slow”, “optimize”, “query N+1”, “bundle size” | [performance.md](40-quality/performance.md) | 40 |
| “deploy”, “pipeline”, “CI failure” | [ci-cd.md](40-quality/ci-cd.md) | 40 |
| “lint backend”, “ruff”, “pre-commit”, “formato Python” | [ci-cd.md](40-quality/ci-cd.md) | 40 |
| "N+1", "select_related", "prefetch_related", "queries en serializer", "slow list endpoint", "assertNumQueries" | [zero-n-plus-one-policy.md](90-governance/zero-n-plus-one-policy.md) | 90 |
| "any type", "TypeScript unknown", "type escape hatch" | [zero-any-policy.md](90-governance/zero-any-policy.md) | 90 |
| “versioning”, “release process”, “SemVer”, “how to version” | [versioning-policy.md](90-governance/versioning-policy.md) | 90 |
| “naming”, “sufijo de componente”, “FormModal prohibido”, “cómo nombrar”, “Drawer vs Modal”, “nombre de archivo”, “naming hook”, “naming type” | [naming-conventions.md](90-governance/naming-conventions.md) | 90 |
| “ADR”, “decision record”, “major change” | [adr/README.md](10-architecture/adr/README.md) | 10 |
| “signals”, “signal receiver”, “post_save hook”, “cross-app event” | [workflow-signals-registry.md](10-architecture/workflow-signals-registry.md) | 10 |
| “entity identity”, “entity prefix”, “registry”, “display id”, “centralized icons” | [entity-identity.md](20-contracts/entity-identity.md) | 20 |
| “searchable entity”, “global search”, “index”, “rebuild search” | [add-searchable-entity.md](30-playbooks/add-searchable-entity.md) | 30 |
| "UI audit", "sobreingeniería", "ad-hoc que compartido ya resuelve", "centralizar componente", "simplificar shared", "deuda design system", "DataTable bloated", "refactor componentes shared", "barrel compartido" | [design-system-ui-audit.md](50-audit/design-system-ui-audit.md) | 50 |
| “KPI”, “métrica”, “stat”, “StatCard”, “Metric”, “MetricStrip”, “ChartCard”, “tarjeta de gráfico”, “valor mono”, “kpi-value” | [component-metric.md](20-contracts/component-metric.md) | 20 |
| “card”, “tarjeta”, “ChoiceCard”, “CardSurface”, “CardRail”, “CardLead”, “cardAnatomy”, “surface-item”, “card-flat”, “card-base”, “qué card uso”, “rol de card” | [component-card-family.md](20-contracts/component-card-family.md) | 20 |
| “radio”, “rounded”, “esquinas”, “superficie”, “sombra”, “surface-item”, “surface-panel”, “flush-panel”, “cinta CMYK” | [geometry-surfaces.md](20-contracts/geometry-surfaces.md) |
| “banner”, “aviso”, “alerta”, “warning”, “notificación inline”, “InfoBlock”, “Alert”, “banda de estado”, “bleed” | [component-banner.md](20-contracts/component-banner.md) | 20 |
| “DataTable”, “view mode”, “card view”, “kanban view”, “view switching”, “cardMode”, “isLoading skeleton”, “EntityCard”, “variant embedded” | [component-datatable-views.md](20-contracts/component-datatable-views.md) | 20 |
| “analytics”, “chart”, “analytics panel”, “DataTable analytics” | [add-analytics-panel.md](30-playbooks/add-analytics-panel.md) | 30 |
| “search bar”, “filter”, “búsqueda”, “filtro”, “useUnifiedSearch”, “UnifiedSearchBar”, “unifiedSearchDef”, “searchDef”, “segmentation”, “SegmentationBar”, “SmartSearchBar”, “date filter in toolbar” | [component-collection-toolbar.md](20-contracts/component-collection-toolbar.md) (reemplaza a `unified-searchbar.md`, retirado) | 20 |
| “stale cache”, “queryKey mismatch”, “FSD compliance”, “invariante #4”, “invariante #5”, “raw api en componente”, “useMutation en componente”, “refactor data layer” | [frontend-fsd.md](10-architecture/frontend-fsd.md) | 10 |
| “delete entity”, “borrar”, “anular”, “archivar”, “soft delete”, “hard delete”, “archive vs annul”, “is_active”, “status=cancelled” | [deletion-policy.md](20-contracts/deletion-policy.md) | 20 |
| “editar documento contabilizado”, “bloqueo de edición”, “EditPolicy”, “DOCUMENT_LOCKED”, “is_editable”, “frozen_fields”, “campos congelados” | [ADR-0091](10-architecture/adr/0091-economic-immutability-edit-policy.md) + [state-map.md](20-contracts/state-map.md) | 10/20 |
| “realtime”, “WebSocket”, “SSE”, “EventSource”, “Django Channels”, “live update”, “push notification”, “useDraftSync”, “useNotifications” | [realtime-channels.md](20-contracts/realtime-channels.md) | 20 |
| “marco de drawer”, “arquetipo de drawer”, “EntityDrawer”, “modo vista/edición”, “edit_lock”, “drawer de catálogo / ficha maestra / registro / libro” | [component-entity-drawer.md](20-contracts/component-entity-drawer.md) + [ADR-0170](10-architecture/adr/0170-marco-unico-drawers-de-entidades.md) | 20/10 |
| “entity drawer”, “openEntity”, “drawer registry”, “abrir documento origen”, “DocumentRefLink”, “useNavigator”, “?open”, “drill-down”, “drawer modes (view/edit/create)”, “TransactionViewModal” | [component-entity-drawers.md](20-contracts/component-entity-drawers.md) | 20 |
| “idempotency”, “Idempotency-Key”, “double-click”, “duplicate request”, “retry safe” | [idempotency.md](20-contracts/idempotency.md) | 20 |
| “document relations”, “related documents”, “DocumentRef”, “relation provider”, “open document”, “deep link”, “useNavigator”, “?open=”, “open_as” | [document-relations.md](20-contracts/document-relations.md) | 20 |
| “document sheet”, “ficha documental”, “relations tab”, “Order Hub replacement”, “lifecycle strip”, “document actions” | [component-document-sheet.md](20-contracts/component-document-sheet.md) | 20 |
| “comments”, “comentarios”, “mentions”, “menciones”, “threads”, “collaboration”, “EntitySidebar” | [component-entity-comments.md](20-contracts/component-entity-comments.md) | 20 |
| “export PDF”, “export Excel”, “export CSV”, “WeasyPrint”, “openpyxl”, “generar reporte descargable”, “libro de ventas xlsx” | [export-formats.md](20-contracts/export-formats.md) | 20 |
| “import CSV”, “import Excel”, “bulk upload”, “importar contactos/productos”, “column mapping”, “preview import”, “DataManagement” | [import-csv-xlsx.md](20-contracts/import-csv-xlsx.md) | 20 |
| “agregar realtime”, “nuevo consumer WS”, “nuevo endpoint SSE”, “implementar notificación live” | [add-realtime-channel.md](30-playbooks/add-realtime-channel.md) | 30 |
| “agregar export PDF/Excel”, “generar factura PDF”, “implementar libro xlsx”, “descarga de reporte” | [add-export-pdf-excel.md](30-playbooks/add-export-pdf-excel.md) | 30 |
| “agregar import CSV/XLSX”, “implementar bulk upload”, “preview + commit import” | [add-bulk-import.md](30-playbooks/add-bulk-import.md) | 30 |
| “subir a producción”, “desplegar en producción”, “release”, “deploy-prod”, “aprobación”, “volver atrás”, “rollback”, “pase a producción” | [release-to-production.md](30-playbooks/release-to-production.md) | 30 |
| “backup Postgres”, “pg_dump”, “restore”, “subir backup a R2”, “test mensual de backup” | [backup-and-restore-postgres.md](30-playbooks/backup-and-restore-postgres.md) | 30 |
| “disaster recovery”, “el ERP no levanta”, “runbook incidente”, “DB corrupta”, “host caído”, “restore en emergencia” | [disaster-recovery-pyme.md](30-playbooks/disaster-recovery-pyme.md) | 30 |
| “aggregator”, “features/orders”, “feature sin barrel root”, “hub de visualización”, “agregar varias entities” | [frontend-fsd.md#aggregator-pattern](10-architecture/frontend-fsd.md#aggregator-pattern-read-only-feature-without-root-barrel) | 10 |
| “créditos bancarios”, “préstamos”, “cuotas”, “amortización”, “UF”, “tarjeta de crédito estado/pago”, “cheques propios/girados”, “endoso”, “Centro de Bancos”, “roadmap bancos”, “pendientes de tesorería” | [ADR-0033](10-architecture/adr/0033-bank-loans-liabilidad-y-uf.md) · [ADR-0034](10-architecture/adr/0034-credit-card-statement-and-payment.md) · [ADR-0035](10-architecture/adr/0035-checks-issued-endorsed.md) · [bank-reconciliation-roadmap.md](30-playbooks/bank-reconciliation-roadmap.md) | 10 |
| “graph”, “graphify”, “knowledge graph”, “usar el grafo”, “query sobre el codebase”, “qué skill GStack”, “routing a skills”, “analizar el codebase” | [50-tooling/graph-gstack-workflow.md](50-tooling/graph-gstack-workflow.md) | 50 |

## Global invariants

They are listed in the root [AGENTS.md](../AGENTS.md#global-invariants), copied from [GOVERNANCE.md](90-governance/GOVERNANCE.md), which holds every rule and says which ones are checked automatically.

## Agentic model instructions

You are operating on ERPGrafico. Before any implementation:

- [ ] Matched intent in routing table above
- [ ] Read target playbook fully
- [ ] Read all preconditions listed in playbook frontmatter
- [ ] **UI Pre-flight:** Consulted `docs/20-contracts/component-decision-tree.md` to avoid re-inventing components.
- [ ] **Styling Pre-flight:** Read `frontend/app/globals.css` to verify available semantic color tokens.
- [ ] Verified invariants above are not violated by proposed change
- [ ] Ran validation commands listed in playbook

If no playbook matches, STOP. Ask user which intent applies or propose new playbook.

## Document lifecycle

- Every doc has frontmatter: `status`, `owner`, `last_review`.
- Stale if `last_review` > 6 months (checked by hand; nothing warns).
- Contract docs (layer 20) cannot change without ADR.
