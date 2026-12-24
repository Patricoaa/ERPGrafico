import { describe, expect, it } from "vitest"
import type { Product } from "@/types/entities"
import { combinationKey, hasNewValue, initialPlan, planVariants, saveRows, type PickedAttribute, type VariantCorrections } from "../variantDraft"
import { variantGaps } from "../variantMissing"

const attributes = [
    { id: 1, name: "Papel", values: [{ id: 10, value: "Couché" }, { id: 11, value: "Bond" }] },
    { id: 2, name: "Tamaño", values: [{ id: 20, value: "A4" }, { id: 21, value: "A5" }] },
]
const NAMES: Record<number, string> = { 10: "Couché", 11: "Bond", 20: "A4", 21: "A5" }
const variant = (id: number, values: number[], over: Partial<Product> = {}) => ({
    id, name: `V${id}`, is_active: true,
    attribute_values_data: values.map((v) => ({ id: v, attribute: v < 20 ? 1 : 2, attribute_name: "", value: NAMES[v] })), ...over,
}) as unknown as Product
const pick = (attribute: number, values: number[], current?: number): PickedAttribute =>
    ({ attribute, values, needsCurrent: current !== undefined, current: current ?? null })
const plan = (picked: PickedAttribute[], variants: Product[] = [], corrections: VariantCorrections = {}) =>
    planVariants({ attributes, picked, variants, templateName: "Tarjeta", corrections })

describe("planVariants (#851)", () => {
    it("combina en orden de atributo, con el nombre automático del servidor", () => {
        const { drafts } = plan([pick(2, [20, 21]), pick(1, [10])])
        expect(drafts.map((d) => d.name)).toEqual(["Tarjeta (Couché, A4)", "Tarjeta (Couché, A5)"])
    })

    it("omite las activas y restaura las archivadas con su nombre", () => {
        const { drafts } = plan([pick(1, [10, 11])], [variant(1, [10]), variant(2, [11], { is_active: false, name: "La vieja" })])
        expect(drafts).toMatchObject([{ key: "c11", name: "La vieja", restores: true }])
    })

    it("un atributo nuevo actualiza las existentes con el valor indicado", () => {
        const result = plan([pick(1, [10]), pick(2, [20, 21], 20)], [variant(1, [10])])
        expect(result.updates).toEqual([{ id: 1, values: [10, 20] }])
        expect(result.drafts.map((d) => d.key)).toEqual(["c10-21"])
        expect(saveRows(result, result.drafts, {})).toEqual([{ id: 1, values: [10, 20] }, { values: [10, 21] }])
    })

    it("sin valores en un atributo, o sobre el tope, no lista combinaciones", () => {
        expect(plan([pick(1, [10]), pick(2, [])]).drafts).toEqual([])
        const many = Array.from({ length: 201 }, (_, i) => i + 100)
        expect(plan([pick(1, many)])).toMatchObject({ drafts: [], combinations: 201 })
    })

    it("una corrección cambia la variante y deja libre su combinación anterior", () => {
        const result = plan([pick(1, [10, 11])], [variant(1, [10])], { 1: [11] })
        expect(result).toMatchObject({ corrected: 1, updates: [{ id: 1, values: [11] }] })
        expect(result.drafts.map((d) => d.key)).toEqual(["c10"])
        // Dejarla igual no es un cambio.
        expect(plan([pick(1, [10])], [variant(1, [10])], { 1: [10] })).toMatchObject({ corrected: 0, updates: [] })
    })

    it("una corrección no puede repetir la combinación de otra, archivada incluida; intercambiarlas sí", () => {
        const both = [variant(1, [10]), variant(2, [11])]
        expect([...plan([], both, { 1: [11] }).conflicts]).toEqual([1])
        expect(plan([], both, { 1: [11], 2: [10] }).conflicts.size).toBe(0)
        expect([...plan([], [variant(1, [10]), variant(2, [11], { is_active: false })], { 1: [11] }).conflicts]).toEqual([1])
    })

    it("solo envía el nombre si se escribió otro", () => {
        const { drafts } = plan([pick(1, [10, 11])])
        expect(saveRows({ updates: [] }, drafts, { c10: "Tarjeta premium", c11: " Tarjeta (Bond) " })).toEqual([{ values: [10], name: "Tarjeta premium" }, { values: [11] }])
        expect(saveRows({ updates: [] }, drafts, { c10: "" })[0]).toEqual({ values: [10], name: "" })
    })
})

describe("initialPlan", () => {
    it("parte de los atributos en uso y solo propone combinaciones con un valor recién elegido", () => {
        const start = initialPlan({ attributes, variants: [variant(1, [10, 20])], pending: [] })
        expect(start.picked.map((p) => p.values)).toEqual([[10], [20]])
        const offered = (picked: PickedAttribute[], initial: PickedAttribute[]) => plan(picked).drafts.filter((d) => hasNewValue(d, picked, initial)).map((d) => d.key)
        expect(offered([pick(1, [10, 11]), pick(2, [20])], start.picked)).toEqual(["c11-20"])
        // Lo que ya faltaba entre los valores de partida no se propone.
        const known = [pick(1, [10, 11]), pick(2, [20, 21])]
        expect(offered(known, known)).toEqual([])
        // Un atributo nuevo: lo conocido es el valor que toman las actuales.
        expect(offered([pick(1, [10]), pick(2, [20, 21], 20)], [pick(1, [10])])).toEqual(["c10-21"])
    })

    it("recupera lo elegido en un producto sin guardar", () => {
        const start = initialPlan({ attributes, variants: [], pending: [{ values: [10], name: "Una" }, { values: [11], name: "" }] })
        expect(start).toMatchObject({ names: { c10: "Una" }, choices: { c10: true, c11: true } })
        expect(combinationKey([21, 10])).toBe("c10-21")
    })
})

describe("variantGaps", () => {
    it("precio, LdM solo con entrega inmediata, y código", () => {
        expect(variantGaps(variant(1, [], { list_price_gross: 0, allows_immediate_delivery: true }))).toEqual(["price", "bom", "barcode"])
        expect(variantGaps(variant(1, [], { price_mode: "OPEN", barcodes: [{ code: "1", description: "" }] }))).toEqual([])
        expect(variantGaps(variant(1, [], { can_be_sold: false, allows_immediate_delivery: true, has_active_bom: true }))).toEqual(["barcode"])
    })
})
