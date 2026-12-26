"use client"

import * as React from "react"
import { useViewMode } from "@/hooks/useViewMode"
import { useIsMobile } from "@/hooks/useIsMobile"
import type { EntityLabel } from "@/lib/entity-registry"
import type { CollectionViewMode } from "./Collection"

/** entity-view mode → the `?view=` value `useViewMode` uses (`list` for the table). */
const toLegacy = (mode: CollectionViewMode): string => (mode === "table" ? "list" : mode)

/**
 * URL parity for the collection view (ADR-0087 lote 1): the same `?view=` param and saved
 * preference as `useViewMode`, translated to entity-view modes (`list` ↔ `table`, `card` ↔ `card`).
 * Pass the result to `<Collection.Root view onViewChange>`.
 */
export function useCollectionViewMode(label: EntityLabel, defaultView?: CollectionViewMode) {
    // The default is the page's choice (ADR-0210): omitted means the table. On a phone the table cuts
    // its columns and actions (P2-7), so with no `?view=` and no saved preference it opens as cards;
    // `Collection.View` falls back to the table when the page declares no card layout.
    const narrow = useIsMobile()
    const fallback = narrow ? "card" : defaultView && toLegacy(defaultView)
    const { currentView, handleViewChange } = useViewMode(label, fallback)
    // Legacy card-like views ("card", "grid") render as cards; anything else (including the former
    // "analytics" view, now `useCollectionAnalytics`) as the table.
    const view: CollectionViewMode = currentView === "card" || currentView === "grid" ? "card" : currentView === "kanban" || currentView === "timeline" ? currentView : "table"
    const onViewChange = React.useCallback((next: CollectionViewMode) => handleViewChange(toLegacy(next)), [handleViewChange])
    return { view, onViewChange }
}
