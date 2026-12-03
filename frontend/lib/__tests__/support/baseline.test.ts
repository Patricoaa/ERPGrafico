import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { diffBaseline, loadBaseline, writeBaseline } from "./baseline"

describe("diffBaseline", () => {
    it("added: lo que está en current y no en el baseline", () => {
        const d = diffBaseline({ "a.tsx": ["x", "y"] }, { "a.tsx": ["x"] })
        expect(d.added).toEqual([{ key: "a.tsx", id: "y" }])
        expect(d.stale).toEqual([])
    })

    it("stale: lo que está en el baseline y ya no se incumple, incluso si el archivo desapareció", () => {
        const d = diffBaseline({}, { "gone.tsx": ["x"], "b.tsx": ["p", "q"] })
        expect(d.stale).toEqual([{ key: "b.tsx", id: "p" }, { key: "b.tsx", id: "q" }, { key: "gone.tsx", id: "x" }])
    })

    it("listas iguales no dan diferencias y el orden no importa", () => {
        const d = diffBaseline({ "a.tsx": ["y", "x"] }, { "a.tsx": ["x", "y"] })
        expect(d).toEqual({ added: [], stale: [] })
    })

    it("un id repetido se cuenta: una ocurrencia nueva del mismo id es added", () => {
        const d = diffBaseline({ "a.tsx": ["p-6", "p-6"] }, { "a.tsx": ["p-6"] })
        expect(d.added).toEqual([{ key: "a.tsx", id: "p-6" }])
    })
})

describe("loadBaseline / writeBaseline", () => {
    it("escribe JSON ordenado con salto final y lo vuelve a leer", () => {
        const file = join(mkdtempSync(join(tmpdir(), "baseline-")), "b.json")
        writeBaseline(file, { "z.tsx": ["b", "a"], "a.tsx": ["x"] })
        const text = readFileSync(file, "utf8")
        expect(text.endsWith("\n")).toBe(true)
        expect(Object.keys(JSON.parse(text))).toEqual(["a.tsx", "z.tsx"])
        expect(loadBaseline(file)).toEqual({ "a.tsx": ["x"], "z.tsx": ["a", "b"] })
    })

    it("loadBaseline devuelve {} si el archivo no existe", () => {
        expect(loadBaseline(join(tmpdir(), "no-existe-baseline.json"))).toEqual({})
    })

    it("loadBaseline lee un archivo escrito a mano", () => {
        const file = join(mkdtempSync(join(tmpdir(), "baseline-")), "c.json")
        writeFileSync(file, JSON.stringify({ "a.tsx": ["x"] }))
        expect(loadBaseline(file)).toEqual({ "a.tsx": ["x"] })
    })
})
