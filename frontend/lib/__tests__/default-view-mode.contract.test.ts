import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * Default view of a collection, entity by entity (P2-3, ADR-0210: the default is the page's choice).
 * Where people compare, filter and scan many records (documents, contacts, movements, checks, sessions)
 * the default is the table. Only these entities are born as cards, because the image, the status or
 * the few records are the point; adding one is a product decision, not a reflex.
 */
const CARD_BY_DESIGN: Record<string, string> = {
    "hr.employee": "personas: la foto y el cargo son lo que se busca",
    "inventory.product": "catálogo: la imagen decide",
    "inventory.subscription": "pocas suscripciones, cada una con su estado y su vencimiento",
    "tax.taxperiod": "un período por tarjeta, con su semáforo de declaración",
    "treasury.treasuryaccount": "pocas cuentas, el saldo de cada una es lo que importa",
}

const ROOT = join(__dirname, "..", "..")

function sources(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name)
        if (name === "node_modules" || name === "__tests__") return []
        if (statSync(path).isDirectory()) return sources(path)
        return /\.tsx$/.test(name) && !/\.(test|stories)\./.test(name) ? [path] : []
    })
}

describe("vista por defecto de las colecciones (P2-3)", () => {
    it("solo las entidades declaradas nacen en tarjetas", () => {
        const found = new Set<string>()
        for (const file of sources(join(ROOT, "features"))) {
            const text = readFileSync(file, "utf8")
            for (const m of text.matchAll(/useCollectionViewMode\(\s*["']([\w.]+)["']\s*,\s*["']card["']\s*\)/g)) found.add(m[1])
        }
        const undeclared = [...found].filter((k) => !(k in CARD_BY_DESIGN))
        expect(undeclared, `Entidades que nacen en tarjetas sin declararlo (${relative(ROOT, ROOT) || "."}): decide en CARD_BY_DESIGN`).toEqual([])
    })

    it("la lista declarada no tiene entradas viejas", () => {
        const found = new Set<string>()
        for (const file of sources(join(ROOT, "features"))) {
            const text = readFileSync(file, "utf8")
            for (const m of text.matchAll(/useCollectionViewMode\(\s*["']([\w.]+)["']\s*,\s*["']card["']\s*\)/g)) found.add(m[1])
        }
        expect([...found].sort()).toEqual(Object.keys(CARD_BY_DESIGN).sort())
    })
})
