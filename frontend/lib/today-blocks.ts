/**
 * Bloques de la pantalla «Hoy» (ADR-0246). Se muestran por permisos, no por nombre de puesto: un
 * puesto nuevo obtiene su «Hoy» sin configurarlo. Un bloque sin permiso no se monta ni pide datos.
 */
export type TodayBlockId = "work" | "decisions" | "billing" | "cash"

const BLOCK_PERMISSION = {
    work: "production.view_dashboard_production",
    billing: "sales.view_dashboard_sales",
    cash: "treasury.view_dashboard_treasury",
} as const

/**
 * Bloques que le corresponden a la persona. «Por decidir» (su bandeja) acompaña a cualquiera que
 * tenga al menos un bloque de trabajo; sin bloques de trabajo no hay «Hoy» y rige ADR-0242.
 */
export function todayBlocks(can: (permission: string) => boolean): TodayBlockId[] {
    const own = (Object.keys(BLOCK_PERMISSION) as Array<keyof typeof BLOCK_PERMISSION>).filter((id) => can(BLOCK_PERMISSION[id]))
    return own.length === 0 ? [] : [own.includes("work") ? "work" : null, "decisions", ...own.filter((id) => id !== "work")].filter((id): id is TodayBlockId => id !== null)
}
