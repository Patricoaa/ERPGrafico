"use client"

import { useCallback, useMemo, type ReactNode } from "react"
import { isNavigationAction, renderActions, toDrawerItems, type DocumentActionItem, type EntityActionsReturn, type StructuredAction } from "@/components/shared"
import { useAuth } from "@/contexts/AuthContext"
import { getEntityMetadata } from "@/lib/entity-registry"
import { ROW_ACTIONS } from "@/lib/row-actions"
import { changePermissionOf } from "./useEntityDrawerMode"

export interface RecordActions<T> {
    /** entity-view `Collection.Root actions`. */
    forCollection: (item: T, surface: "table" | "card") => ReactNode
    /** Items of the drawer's ⋮; `[]` while creating. */
    forDrawer: (item: T | null | undefined) => DocumentActionItem[]
}

/**
 * One definition of a record's actions for the row and the drawer (ADR-0171, #419). Write and destructive
 * actions are disabled, with the same reason on both surfaces, without the label's change permission.
 */
export function useRecordActions<T, Ctx>(def: EntityActionsReturn<T, Ctx>, ctx: Ctx, label: string): RecordActions<T> {
    const { can } = useAuth()
    const allowed = can(changePermissionOf(label))
    const title = (getEntityMetadata(label)?.title ?? label.split(".").pop() ?? label).toLowerCase()
    const reason = `No tienes permiso para editar ${title}`

    const gate = useCallback((actions: StructuredAction[]): StructuredAction[] => {
        if (allowed) return actions
        return actions.map((a) => {
            // Opening the record stays allowed: without permission it opens in view mode.
            if (!('action' in a) || ROW_ACTIONS[a.action].intent === "read" || isNavigationAction(a.action)) return a
            return { ...a, disabled: true, disabledReason: reason }
        })
    }, [allowed, reason])

    return useMemo(() => {
        // A legacy JSX definition passes through untouched.
        const forCollection = (item: T, surface: "table" | "card"): ReactNode => {
            const structured = def.structured(item, ctx)
            if (structured.length === 0) return def.forCollection(ctx)(item, surface)
            return renderActions(gate(structured))
        }
        const forDrawer = (item: T | null | undefined) => (item ? toDrawerItems(gate(def.structured(item, ctx))) : [])
        return { forCollection, forDrawer }
    }, [def, ctx, gate])
}
