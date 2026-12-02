import { existsSync, readFileSync, writeFileSync } from "node:fs"

/**
 * Baseline de un ratchet (ADR-0172): `{ archivo: [id, …] }`. Un id repetido cuenta como varias
 * ocurrencias. Una entrada nueva falla (`added`); una que ya no se incumple también (`stale`), así
 * que la lista solo puede encogerse.
 */
export type Baseline = Record<string, string[]>
export interface BaselineEntry { key: string; id: string }

function counts(ids: string[]): Map<string, number> {
    const m = new Map<string, number>()
    for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1)
    return m
}

function surplus(left: Baseline, right: Baseline): BaselineEntry[] {
    const out: BaselineEntry[] = []
    for (const key of Object.keys(left).sort()) {
        const have = counts(left[key])
        const other = counts(right[key] ?? [])
        for (const id of [...have.keys()].sort()) {
            const extra = (have.get(id) ?? 0) - (other.get(id) ?? 0)
            for (let i = 0; i < extra; i++) out.push({ key, id })
        }
    }
    return out
}

export function diffBaseline(current: Baseline, baseline: Baseline): { added: BaselineEntry[]; stale: BaselineEntry[] } {
    return { added: surplus(current, baseline), stale: surplus(baseline, current) }
}

export function loadBaseline(path: string): Baseline {
    if (!existsSync(path)) return {}
    return JSON.parse(readFileSync(path, "utf8")) as Baseline
}

export function writeBaseline(path: string, data: Baseline): void {
    const sorted: Baseline = {}
    for (const key of Object.keys(data).sort()) sorted[key] = [...data[key]].sort()
    writeFileSync(path, `${JSON.stringify(sorted, null, 2)}\n`)
}
