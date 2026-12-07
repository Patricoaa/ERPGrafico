#!/usr/bin/env node
/**
 * Runs ESLint once over the whole tree, fails on any error, and compares the warning
 * census with eslint-rules/warnings-baseline.json (see eslint-rules/warnings-ratchet.mjs).
 *
 *   npm run lint:ratchet              check (CI)
 *   npm run lint:ratchet -- --update  rewrite the baseline (only ever to a lower number)
 */
import { ESLint } from "eslint"
import { readFileSync, writeFileSync, existsSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { census, compare, total } from "../eslint-rules/warnings-ratchet.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const baselinePath = path.join(root, "eslint-rules", "warnings-baseline.json")
const update = process.argv.includes("--update")

const eslint = new ESLint({ cwd: root, cache: true, cacheLocation: ".eslintcache-ratchet" })
const results = await eslint.lintFiles(["."])
const { errors, cells } = census(results, root)

if (errors > 0) {
    console.error(`lint:ratchet: ${errors} ESLint error(s). Run \`npm run lint -- --quiet\` for the detail.`)
    process.exit(1)
}

const hasBaseline = existsSync(baselinePath)
const baseline = hasBaseline ? JSON.parse(readFileSync(baselinePath, "utf8")) : {}

if (update) {
    const raised = !hasBaseline ? [] : compare(baseline, cells).filter((p) => p.includes("new warnings"))
    if (raised.length > 0) {
        console.error("lint:ratchet: refusing to raise the baseline:\n  " + raised.join("\n  "))
        process.exit(1)
    }
    const sorted = Object.fromEntries(
        Object.keys(cells).sort().map((b) => [b, Object.fromEntries(Object.entries(cells[b]).sort())]),
    )
    writeFileSync(baselinePath, JSON.stringify(sorted, null, 2) + "\n")
    console.log(`lint:ratchet: baseline written (${total(cells)} warnings).`)
    process.exit(0)
}

const problems = compare(baseline, cells)
if (problems.length > 0) {
    console.error(`lint:ratchet: warnings differ from the baseline (${total(baseline)} -> ${total(cells)}):\n  ` + problems.join("\n  "))
    process.exit(1)
}
console.log(`lint:ratchet: ${total(cells)} warnings, 0 errors, matches the baseline.`)
