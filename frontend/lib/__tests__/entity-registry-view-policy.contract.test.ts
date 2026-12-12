/**
 * Contract: the view toggle of a collection can reach every surface its entity declares.
 *
 * `Collection.Toolbar` offers the modes of `ENTITY_REGISTRY[entity.label].viewPolicy`; with no `label`
 * or no policy it silently falls back to table-only (`policyModes`). A declared `card` surface is then
 * unreachable. These checks keep the registry and the entity-view definitions from drifting apart.
 * Folding the policy into `views({ card })` is tracked in issue #682.
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import { ENTITY_REGISTRY } from "../entity-registry"

const here = path.dirname(fileURLToPath(import.meta.url))
const featuresDir = path.resolve(here, "../../features")

const registry: Record<string, { viewPolicy?: { availableViews: string[]; defaultView: string } }> = ENTITY_REGISTRY

/** Entries with no collection of their own (drawer-only or duplicates), so no policy is needed. Issue #682. */
const NO_POLICY_ALLOWED = new Set(["treasury.posterminal", "settings.user", "treasury.cardstatement"])

/** Unlabelled entities that declare `card`: card-only surfaces without a toggle (Collection.View card only). */
const UNLABELLED_CARD_ALLOWED = new Set([
    "bankCheckingAccount.entity.ts",
    "bankCreditCard.entity.ts",
    "bankLoanOverview.entity.ts",
    // Report with a table and a card but no label: to verify whether the card is reachable.
    "stockReport.entity.tsx",
])

function entityFiles(dir: string): string[] {
    const out: string[] = []
    for (const name of readdirSync(dir)) {
        const full = path.join(dir, name)
        if (statSync(full).isDirectory()) out.push(...entityFiles(full))
        else if (/\.entity\.tsx?$/.test(name) && full.includes(`${path.sep}entity-view${path.sep}`)) out.push(full)
    }
    return out
}

interface EntityFile {
    name: string
    labels: string[]
    declaresCard: boolean
}

/** Single-definition entity files only: with several `defineEntity` in one file the card cannot be tied to a label by text. */
const files: EntityFile[] = entityFiles(featuresDir)
    .map((file) => ({ name: path.basename(file), src: readFileSync(file, "utf8") }))
    .filter(({ src }) => (src.match(/defineEntity</g) ?? []).length === 1)
    .map(({ name, src }) => {
        const afterViews = src.includes(".views(") ? src.slice(src.indexOf(".views(")) : ""
        return {
            name,
            labels: [...src.matchAll(/^ {4}label:\s*"([a-z]+\.[a-z-]+)"/gm)].map((m) => m[1]),
            declaresCard: /\bcard\s*:/.test(afterViews),
        }
    })

describe("entity registry view policy", () => {
    it("every defaultView is one of its availableViews", () => {
        const offenders = Object.entries(registry)
            .filter(([, entry]) => entry.viewPolicy && !entry.viewPolicy.availableViews.includes(entry.viewPolicy.defaultView))
            .map(([label]) => label)
        expect(offenders).toEqual([])
    })

    it("only the documented entries have no viewPolicy", () => {
        const missing = Object.entries(registry)
            .filter(([label, entry]) => !entry.viewPolicy && !NO_POLICY_ALLOWED.has(label))
            .map(([label]) => label)
        expect(missing).toEqual([])
    })

    it("the allowlist of entries without policy has no stale names", () => {
        const stale = [...NO_POLICY_ALLOWED].filter((label) => !(label in registry) || registry[label].viewPolicy)
        expect(stale).toEqual([])
    })

    it("an entity that declares a card surface allows card in its registry policy", () => {
        const offenders = files
            .filter((f) => f.declaresCard)
            .flatMap((f) => f.labels.map((label) => ({ file: f.name, label })))
            .filter(({ label }) => {
                const views = registry[label]?.viewPolicy?.availableViews ?? []
                return !views.includes("card") && !views.includes("grid")
            })
        expect(offenders).toEqual([])
    })

    it("an entity that declares a card surface has a registry label, or is on the card-only allowlist", () => {
        const offenders = files
            .filter((f) => f.declaresCard && f.labels.length === 0 && !UNLABELLED_CARD_ALLOWED.has(f.name))
            .map((f) => f.name)
        expect(offenders).toEqual([])
    })

    it("the unlabelled-card allowlist has no stale names", () => {
        const stale = [...UNLABELLED_CARD_ALLOWED].filter((name) => {
            const f = files.find((candidate) => candidate.name === name)
            return !f || !f.declaresCard || f.labels.length > 0
        })
        expect(stale).toEqual([])
    })
})
