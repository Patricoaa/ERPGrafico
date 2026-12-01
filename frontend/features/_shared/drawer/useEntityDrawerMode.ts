import { useAuth } from "@/contexts/AuthContext"
import { editLockOf } from "@/lib/edit-policy"
import { getEntityMetadata } from "@/lib/entity-registry"
import { resolveEntityDrawerMode, type EntityDrawerArchetype, type EntityDrawerModeResult } from "./resolveEntityDrawerMode"

/** Django codename that allows editing `label`: declared in the registry, else `{app}.change_{model}`. */
export function changePermissionOf(label: string): string {
    const declared = getEntityMetadata(label)?.changePermission
    if (declared) return declared
    const [app, model] = label.split(".")
    return `${app}.change_${model}`
}

/** Permission to delete a record: `delete_*` of the same model as the change permission (DRF checks it on DELETE). */
export function deletePermissionOf(label: string): string {
    return changePermissionOf(label).replace(".change_", ".delete_")
}

export function useEntityDrawerMode(
    label: string,
    record: unknown,
    opts: { archetype: EntityDrawerArchetype; recordPending: boolean; recordLockReason?: string },
): EntityDrawerModeResult {
    const { can } = useAuth()
    const meta = getEntityMetadata(label)
    const hasRecord = typeof record === "object" && record !== null && "id" in record && record.id != null
    return resolveEntityDrawerMode({
        archetype: opts.archetype,
        hasRecord,
        recordPending: opts.recordPending,
        canChange: hasRecord ? can(changePermissionOf(label)) : true,
        lock: editLockOf(record),
        entityTitle: meta?.title ?? label.split(".").pop() ?? label,
        recordLockReason: opts.recordLockReason,
    })
}
