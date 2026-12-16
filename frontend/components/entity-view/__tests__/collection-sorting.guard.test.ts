import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * El orden es parte de toda lista (ADR-0158 §6): cada entidad con barra de colección declara `query.sort`
 * y cada pantalla se lo entrega a la tabla. Una excepción se anota aquí con su motivo.
 */
const WITHOUT_SORT: Readonly<Record<string, string>> = {
    ledgerMovementEntity: "solo orden cronológico: el saldo acumulado depende de él",
    budgetVarianceEntity: "informe jerárquico de cuentas",
    distributionPartnerEntity: "columnas fijas: resumen por socio dentro de su ficha",
    profitDistributionEntity: "columnas fijas: historial cronológico",
    auditLogEntity: "columnas fijas: bitácora cronológica",
    saleFulfillmentEntity: "mezcla dos endpoints: el servidor solo ordenaría cada página antes de unirlas",
    purchaseFulfillmentEntity: "mezcla dos endpoints: el servidor solo ordenaría cada página antes de unirlas",
    stockMoveEntity: "sin pantalla que monte la barra de colección",
}

const ROOT = join(__dirname, "..", "..", "..")

function sources(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        if (name === "node_modules" || name === "__tests__" || name.startsWith(".")) return []
        const path = join(dir, name)
        if (statSync(path).isDirectory()) return sources(path)
        return /\.tsx?$/.test(name) && !/\.(test|stories)\./.test(name) ? [path] : []
    })
}

const files = ["features", "app"].flatMap((dir) => sources(join(ROOT, dir))).map((path) => ({ path: relative(ROOT, path), text: readFileSync(path, "utf8") }))

/** `export const x = defineEntity…` blocks that declare a `query`. */
const queryEntities = files
    .filter((f) => f.path.includes("/entity-view/"))
    .flatMap((f) => f.text.split(/^(?=export const )/m))
    .flatMap((block) => {
        const name = /^export const (\w+) = defineEntity\b/.exec(block)?.[1]
        return name && /^ {4}query: \{/m.test(block) ? [{ name, sorts: /^ {8}sort: \{/m.test(block) }] : []
    })

describe("orden en las colecciones (ADR-0158 §6)", () => {
    it("encuentra las entidades con barra de colección", () => {
        expect(queryEntities.length).toBeGreaterThan(50)
    })

    it("cada una declara query.sort o está anotada como excepción", () => {
        const missing = queryEntities.filter((e) => !e.sorts && !(e.name in WITHOUT_SORT)).map((e) => e.name)
        expect(missing).toEqual([])
    })

    it("no quedan excepciones que ya no hacen falta", () => {
        const stale = Object.keys(WITHOUT_SORT).filter((name) => !queryEntities.some((e) => e.name === name && !e.sorts))
        expect(stale).toEqual([])
    })

    it("cada pantalla entrega el orden a la tabla", () => {
        const missing = files.flatMap(({ path, text }) =>
            [...text.matchAll(/const (\w+) = useCollectionQuery\(([^,)]+(?:\?[^,)]+)?)/g)].flatMap(([, query, entity]) => {
                const excluded = Object.keys(WITHOUT_SORT).some((name) => entity.includes(name))
                return excluded || text.includes(`${query}.sorting`) ? [] : [`${path}: ${query}.sorting`]
            }),
        )
        expect(missing).toEqual([])
    })
})
