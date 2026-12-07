/**
 * Global ESLint warning ratchet (issue #495).
 *
 * `npm run lint` only blocks errors. This module turns the warning count into a
 * one-directional number: a census of `rule x folder` cells is compared with the
 * committed baseline (eslint-rules/warnings-baseline.json).
 *
 *  - a cell that GROWS, or a new cell, fails (a new warning entered);
 *  - a cell that SHRINKS also fails until the baseline is updated, so every
 *    improvement is recorded in the same change that makes it
 *    (`npm run lint:ratchet -- --update`).
 *
 * Pure functions only (no ESLint import) so they are unit-testable.
 */

const NO_RULE = "(no-rule)"

/** Folder bucket: two segments under features/ and components/, otherwise the first. */
export function bucketOf(relPath) {
    const parts = relPath.split("/")
    if (parts.length === 1) return "(root)"
    if (parts[0] === "features" || parts[0] === "components") {
        return parts.length > 2 ? `${parts[0]}/${parts[1]}` : parts[0]
    }
    return parts[0]
}

/**
 * @param {Array<{ filePath: string, messages: Array<{ severity: number, ruleId: string | null }> }>} results
 * @param {string} root absolute path the folders are relative to
 * @returns {{ errors: number, cells: Record<string, Record<string, number>> }}
 */
export function census(results, root) {
    const prefix = root.endsWith("/") ? root : `${root}/`
    let errors = 0
    /** @type {Record<string, Record<string, number>>} */
    const cells = {}
    for (const file of results) {
        const rel = file.filePath.startsWith(prefix) ? file.filePath.slice(prefix.length) : file.filePath
        for (const m of file.messages) {
            if (m.severity === 2) {
                errors += 1
                continue
            }
            const bucket = bucketOf(rel)
            const rule = m.ruleId ?? NO_RULE
            cells[bucket] ??= {}
            cells[bucket][rule] = (cells[bucket][rule] ?? 0) + 1
        }
    }
    return { errors, cells }
}

export function total(cells) {
    let sum = 0
    for (const rules of Object.values(cells)) for (const n of Object.values(rules)) sum += n
    return sum
}

/** @returns {string[]} human-readable problems; empty when census === baseline */
export function compare(baseline, current) {
    const problems = []
    const buckets = new Set([...Object.keys(baseline), ...Object.keys(current)])
    for (const bucket of [...buckets].sort()) {
        const rules = new Set([
            ...Object.keys(baseline[bucket] ?? {}),
            ...Object.keys(current[bucket] ?? {}),
        ])
        for (const rule of [...rules].sort()) {
            const before = baseline[bucket]?.[rule] ?? 0
            const now = current[bucket]?.[rule] ?? 0
            if (now > before) {
                problems.push(`${bucket} · ${rule}: ${before} -> ${now} (new warnings; fix them, do not raise the baseline)`)
            } else if (now < before) {
                problems.push(`${bucket} · ${rule}: ${before} -> ${now} (improved; record it with: npm run lint:ratchet -- --update)`)
            }
        }
    }
    return problems
}
