---
id: 0101
title: Workspace tab bar — page navigation plus per-page ephemeral document and tool tabs
status: Proposed
date: 2026-10-26
author: frontend-team
---

# 0101 — Workspace tab bar

**Related:** ADR-0152 (supersedes decisions 6 and 12: records open as one tab each via `openEntity`), ADR-0100 (stack over the origin list, unsaved-changes guard — this ADR replaces its breadcrumbs, `?stack=` and pins), ADR-0079 (module sidebar), ADR-0083 (document sheet), ADR-0020 (`?selected`), contract `module-layout-navigation.md` §2.1.

## Context

ADR-0100 let documents stack over the origin list, first with a "Volver" link, then with breadcrumbs, `?stack=` in the URL and pinned chips. Product feedback rejected that shape: the user expects a **permanent bar at the top of the viewport with tabs**, not a stack with a trail. Tabs are **ephemeral per page** (they close when the page changes), documents and drawers open as tabs, the **Cost Calculator** is one more tab, and pinning is not needed.

## Decision

1. **The tab bar replaces the topbar.** `WorkspaceTabBar` (`components/layout/`, `h-12` = `--header-height`) is the first panel of the viewport in `DashboardShell`; the old topbar is gone. The view's status, actions (`titleActions`, `children`), deep breadcrumbs and the mobile menu button live at its ends (`UserActions` was empty and has been removed). The active tab's content fills the area below the bar (see 10); to see the list again, click the page tab.
2. **One row, one style.** Every tab uses the same folder-tab style: (a) the **page** chosen in the rail (title and icon from the view's header; the only `<h1>` is `sr-only`; not closable; active when no other tab is, clicking it returns to the list without closing the others), (b) the **documents** opened from it and (c) the **Cost Calculator**, only when chosen in the rail. There are no sibling-page tabs and no permanent calculator button: the rail is the only way to pick a page or the tool.
3. **Ephemeral tabs** live in `GlobalModalProvider` (`tabs` + `activeKey`): a document (`openEntity`) or a tool (`openTool("cost-calculator")`). Opening an already-open document activates it; the bar holds at most 8 (the oldest is dropped). Only the active tab is mounted. Tools stay mounted while their tab exists, so the calculator keeps its lines when another tab is active.
4. **They close with the page.** A `pathname` change clears all tabs. Internal links with unsaved changes go through the guard first (capture-phase click handler in the provider).
5. **Closing** a tab (×, middle click, `Delete`, the drawer's X, saving) returns to the tab that opened it (its *origin*; `null` = the page/list), as long as that origin is still open and the user has not switched tabs by hand since (`activateTab` / `showPage` make both tabs involved forget their origin, browser-style). Otherwise it activates the right neighbour, else the left one. Closing an origin hands its children over to its own origin.
6. ~~**List selection** (`?selected`) is one tab, the previewed row: choosing another row replaces it; closing the tab clears `?selected`. `useDocumentSheetRoute` drives this with `openRootEntity` / `closeEntityByRef` / `isEntityOpen`. Documents opened from a document add tabs.~~ **Superseded by ADR-0152** (one tab per record).
7. **Unsaved changes (ADR-0100 §6) are unchanged**: a dirty form blocks opening, switching, closing and leaving until Guardar y continuar / Descartar y continuar / Seguir editando. Because only the active tab is mounted, switching away from a dirty tab asks first.
8. **Module indicator** moves into the tab: its tooltip adds the module when the document lives outside the page's module.
9. **Removed:** `EntityTrail`, `EntityNavigationContext`, `?stack=` (`useDrilldownStackUrl`, `lib/drilldownStackUrl`), pinned documents (`lib/pinnedDocuments`), `goBackEntity`. Tabs are not serialized: reload and shared links do not restore them, and browser Back/Forward no longer touch them.
10. **Panels are always full-size.** Inside a tab, `Drawer` (via `PersistentPanelContext`) fills the whole area under the bar, is not resizable and is not dismissed by outside clicks, so the origin list and the rest of the page are not operable while a tab is open; only the bar is. Close with the drawer's X, Escape or the tab's ×. Nested drawers keep their own size and behaviour.
11. **Accessibility.** The ephemeral group is a `tablist` (`role="tab"`, `aria-selected`, roving `tabindex`); arrows/Home/End move focus, Enter/Space activate, `Delete` closes. Page links are a `nav` with `aria-current="page"`. The close button is a sibling of the tab (no nested interactive).

12. ~~**Page-mounted entity drawers are tabs.** The page keeps rendering its drawer (edit data comes from `useSelectedEntity`, create from `?modal=new`), wrapped in `<EntityPanelTab label {...panel.tab}>`, where `panel = useEntityPanelRoute(...)` is the single place that reads `?selected` / `?action` / `?modal=new`, loads the record and closes: while `open` it registers a `panel` tab (`registerPanelTab`), the drawer is shown only while that tab is active and renders full-size (`PersistentPanelContext`). Closing the tab (×, Delete) calls `onClose` after the unsaved-changes guard; the tab disappears when the page closes the drawer. `id = null` is a creation tab ("Nuevo …").~~ **Superseded by ADR-0152** for records (only creation and `variant` action panels stay page-mounted).
13. **Saving closes the tab and shows where the change landed.** A form closing from inside its own submit is never blocked by its own unsaved-changes guard (`useDirtyGuard` counts it clean while `onValid` runs). The provider then publishes a `SavedRecord` (`useRecentSave`, shell layer, re-exported by `@/components/entity-view`): an entity tab saved via `onSuccess`, or a panel whose close was requested during a submit. The page's `Collection` of that label highlights the row (`bg-primary/10` in the table, a `ring-primary/40` on the card) for ~2.4 s and scrolls it into view. A creation has no id yet: while a creation panel is open the collection snapshots its row ids and highlights the row that was not there (gives up after 8 s, e.g. filtered out or on another page).

### Amendment 1 (2026-11-27) — the Cost Calculator is no longer a tab

Overrides decisions 2(c) and 3 for tools. The Cost Calculator opens from the right **tool rail** (ADR-0162 amendment 2) as a 900 px blocking overlay anchored next to the rail, like the inbox. `ToolTabId`, the `tool` tab type and `openTool` are removed from `GlobalModalProvider`; the bar holds documents, page panels, the reconciliation workbench and notes in emission only. The calculator keeps its lines across close/reopen because `DashboardShell` keeps it mounted after its first opening. Spec: `docs/superpowers/specs/2026-11-27-riel-herramientas-design.md`.

### Amendment 2 (2026-11-30) — tools in the bar and folder-tab idle shape

Overrides Amendment 1's rail anchoring (ADR-0162 amendment 4). `WorkspaceTools` puts Buscar, Calculadora, Bandeja and the active module's ⚙ at the far right of the tab bar; there is no right rail and the mobile tools row is gone. Blocking overlays start below `--header-height` so the bar stays usable. Idle tabs use `bg-muted/30` + `border-border/60` with a 6 px chamfer on the top-right corner (≈10° over `h-9`); the active tab stays on `bg-card`.

### Amendment 3 (2026-11-30) — unlimited tabs and 15° folder shape

Supersedes Amendment 2's cap and chamfer (ADR-0162 amendment 5). There is no 8-tab limit: tabs shrink to `min-w-12` and then scroll horizontally; the active tab is scrolled into view on open/activate. All tabs (active and idle) have `rounded-tr-md` and a 10 px top-right chamfer (≈15° over `h-9`), with the exposed back painted `bg-muted/30`. Idle tabs keep only top/left/right borders; the close X has no hover background.

### Amendment 4 (2026-12-03) — softened chamfer and tool spacing

The 10 px chamfer keeps its ≈15° angle, but the upper vertex where it meets the tab's top edge is softened with an approximately 4 px visual radius. The right-edge workspace tools use `gap-2`, matching the horizontal spacing used for drawer-header actions.

### Amendment 5 (2026-12-03) — slanted idle edge and compact spacing

Idle tabs draw their right border along the 15° chamfer; active tabs have no lower border. A small `gap-0.5` separates neighboring tabs. Calculator and Inbox buttons receive slightly wider hit areas with horizontal padding. Tool icons keep compact `gap-0.5`; the bar itself has `pr-6` so the group is inset from the right edge.

## Consequences

- One mental model: the bar says what is open; no hidden stack.
- Tabs lose their scroll and inner tab on switching (only the active one is mounted). Keeping them alive is an option if usage shows it matters; it would need one Radix sheet per tab.
- The list is not visible while a document tab is active (by design): the page tab returns to it.
- Page-mounted entity drawers (edit via `?selected`, create via `?modal=new`) are tabs too, through `EntityPanelTab` / `useEntityPanelTab` (decision 12). Everything that creates or edits an entity is a tab (drawers, wizards, form modals: a `BaseModal` inside `EntityPanelTab` renders as a full-size panel); one-off actions on a record (pay, deposit, close, confirm, history, read-only details) stay overlays.
- Lost: shareable stack URLs and Back/Forward over documents. The `?selected` URL of the previewed row remains.
