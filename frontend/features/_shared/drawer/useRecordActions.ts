"use client"

import { useCallback, useMemo, type ReactNode } from "react"
import { defaultActionOf, isNavigationAction, renderActions, toDrawerItems, type DocumentActionItem, type EntityActionsReturn, type StructuredAction } from "@/components/shared"
import { useAuth } from "@/contexts/AuthContext"
import { getEntityMetadata } from "@/lib/entity-registry"
import { ROW_ACTIONS } from "@/lib/row-actions"
import { changePermissionOf, deletePermissionOf } from "./useEntityDrawerMode"

export interface RecordActions<T> {
    /** entity-view `Collection.Root actions`. */
    forCollection: (item: T, surface: "table" | "card") => ReactNode
    /** Items of the drawer's ⋮; `[]` while creating. */
    forDrawer: (item: T | null | undefined) => DocumentActionItem[]
    /** Click of the row's only visible action, if it is enabled: the permission gate applies (never use the factory's `defaultAction`). */
    defaultAction: (item: T) => ((e: React.MouseEvent) => void) | null
}

/**
 * One definition of a record's actions for the row and the drawer (ADR-0171, #419). Write and destructive
 * actions are disabled, with the same reason on both surfaces, without the label's change permission;
 * `delete` asks for the delete permission instead (DRF checks `delete_*` on DELETE).
 */
export function useRecordActions<T, Ctx>(def: EntityActionsReturn<T, Ctx>, ctx: Ctx, label: string): RecordActions<T> {
    const { can } = useAuth()
    const allowed = can(changePermissionOf(label))
    const deleteAllowed = can(deletePermissionOf(label))
    const title = (getEntityMetadata(label)?.title ?? label.split(".").pop() ?? label).toLowerCase()
    const reason = `No tienes permiso para editar ${title}`
    const deleteReason = `No tienes permiso para eliminar ${title}`

    const gate = useCallback((actions: StructuredAction[]): StructuredAction[] => {
        return actions.map((a) => {
            // Opening the record stays allowed: without permission it opens in view mode.
            if (!('action' in a) || ROW_ACTIONS[a.action].intent === "read" || isNavigationAction(a.action)) return a
            if (a.action === "delete") return deleteAllowed ? a : { ...a, disabled: true, disabledReason: deleteReason }
            return allowed ? a : { ...a, disabled: true, disabledReason: reason }
        })
    }, [allowed, deleteAllowed, reason, deleteReason])

    return useMemo(() => {
        // A legacy JSX definition passes through untouched.
        const forCollection = (item: T, surface: "table" | "card"): ReactNode => {
            const structured = def.structured(item, ctx)
            if (structured.length === 0) return def.forCollection(ctx)(item, surface)
            return renderActions(gate(structured))
        }
        const forDrawer = (item: T | null | undefined) => (item ? toDrawerItems(gate(def.structured(item, ctx))) : [])
        const defaultAction = (item: T) => defaultActionOf(gate(def.structured(item, ctx)))
        return { forCollection, forDrawer, defaultAction }
    }, [def, ctx, gate])
}
