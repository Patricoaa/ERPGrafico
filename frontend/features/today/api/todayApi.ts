import api from "@/lib/api"

/** Contadores de «mi trabajo» (`GET /production/orders/today/`, ADR-0246). */
export interface WorkToday {
    date: string
    overdue: number
    due_today: number
    mine: number
    by_stage: Record<string, number>
}

export async function getWorkToday(): Promise<WorkToday> {
    const { data } = await api.get<WorkToday>("/production/orders/today/")
    return data
}

/** Total of a list endpoint without downloading it: one row per page, read `count`. */
export async function countRecords(path: string, params: Record<string, string>): Promise<number> {
    const { data } = await api.get<{ count: number }>(path, { params: { ...params, page_size: 1 } })
    return data.count
}
