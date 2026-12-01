import type { EditLock } from "@/lib/edit-policy"

/** Archetypes rendered by EntityDrawer (ADR-0170); documents use DocumentSheet. */
export type EntityDrawerArchetype = "catalog" | "master" | "record" | "ledger"

export interface EntityDrawerModeInput {
    archetype: EntityDrawerArchetype
    hasRecord: boolean
    /** The detail (with `edit_lock`) has not arrived yet: the row is a placeholder. */
    recordPending: boolean
    canChange: boolean
    lock: EditLock | null
    entityTitle: string
    recordLockReason?: string
}

export interface EntityDrawerModeResult {
    mode: "create" | "edit" | "view"
    readOnly: boolean
    lockReason: string | null
    editableFields: string[]
    pending: boolean
}

/** Mode of an entity drawer from permission and edit policy (component-entity-drawer.md §3). */
export function resolveEntityDrawerMode(input: EntityDrawerModeInput): EntityDrawerModeResult {
    const view = (lockReason: string | null, editableFields: string[] = []): EntityDrawerModeResult =>
        ({ mode: "view", readOnly: true, lockReason, editableFields, pending: false })

    if (!input.hasRecord) return { mode: "create", readOnly: false, lockReason: null, editableFields: [], pending: false }
    // What does not need the detail is decided first, so the drawer does not flicker while it loads.
    if (input.archetype === "record") return view(input.recordLockReason ?? null)
    if (input.archetype === "ledger") return view(null)
    if (!input.canChange) return view(`No tienes permiso para editar ${input.entityTitle.toLowerCase()}`)
    // Only the lock lives in the detail.
    if (input.recordPending) return { mode: "edit", readOnly: true, lockReason: null, editableFields: [], pending: true }
    if (input.lock?.locked) return view(input.lock.reason, input.lock.mutable_fields)
    return { mode: "edit", readOnly: false, lockReason: null, editableFields: [], pending: false }
}
