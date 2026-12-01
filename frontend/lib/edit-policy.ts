/** Fields the backend froze because the record already has history (ADR-0091). */
export function frozenFieldsOf(entity: unknown): ReadonlySet<string> {
    if (typeof entity !== "object" || entity === null || !("frozen_fields" in entity)) {
        return new Set()
    }
    const raw = entity.frozen_fields
    return new Set(Array.isArray(raw) ? raw.filter((f): f is string => typeof f === "string") : [])
}

export const FROZEN_FIELD_HINT = "No se puede cambiar: el registro ya tiene movimientos contabilizados."

/** Edit/delete lock of a record, sent by the backend on detail endpoints (ADR-0170). */
export interface EditLock {
    locked: boolean
    code: string | null
    reason: string | null
    mutable_fields: string[]
    deletable: boolean
    delete_reason: string | null
}

const nullableString = (v: unknown): string | null => (typeof v === "string" ? v : null)

/** The record's `edit_lock`, or `null` when the record does not carry it (e.g. a list row). */
export function editLockOf(entity: unknown): EditLock | null {
    if (typeof entity !== "object" || entity === null || !("edit_lock" in entity)) return null
    const raw = entity.edit_lock
    if (typeof raw !== "object" || raw === null || !("locked" in raw)) return null
    const r = raw as Record<string, unknown>
    return {
        locked: r.locked === true,
        code: nullableString(r.code),
        reason: nullableString(r.reason),
        mutable_fields: Array.isArray(r.mutable_fields) ? r.mutable_fields.filter((f): f is string => typeof f === "string") : [],
        deletable: r.deletable !== false,
        delete_reason: nullableString(r.delete_reason),
    }
}
