import { describe, expect, it } from "vitest"
import type { DrawerBodyFacts } from "./drawerBodyFacts"
import { evaluateDrawerBody, type BodyContext, type RuleId } from "./drawerBodyRules"

const clean = (over: Partial<DrawerBodyFacts> = {}): DrawerBodyFacts => ({
    archetype: null, frameTags: [], escapeProps: [], handMade: [], usesTabs: false, tabsUnresolved: false, frameCount: 1, archetypeDynamic: false, tabCount: null, formTabCount: null,
    hasFormProp: false, sectionCount: 0, sectionHeaderCount: 0, usesWorkbenchPanes: false, formTabsWithoutForceMount: null, hasStatRow: false, hasContextProp: false, hasSectionsProp: false,
    hasStatusProp: false, usesDocumentSheet: false, usesCollection: false, usesMetricStrip: false,
    noPaddingUses: [], rootPadding: [], ...over,
})
const ent: BodyContext = { kind: "entity", origin: "user" }
const doc: BodyContext = { kind: "document", origin: "user" }
const rules = (facts: DrawerBodyFacts, ctx: BodyContext): RuleId[] => evaluateDrawerBody(facts, ctx).map((v) => v.rule)

describe("evaluateDrawerBody — marco común", () => {
    it("escape-prop: una violación por prop de escape, con su línea", () => {
        const v = evaluateDrawerBody(clean({ escapeProps: [{ value: "className", line: 12 }] }), ent)
        expect(v).toHaveLength(1)
        expect(v[0]).toMatchObject({ rule: "escape-prop", line: 12, detail: "className" })
        expect(v[0].message).toMatch(/^escape-prop:/)
        expect(rules(clean(), ent)).toEqual([])
    })

    it("hand-made-layout: DrawerLayout y fieldset fallan; <Drawer> lo vigila la prueba de marco", () => {
        expect(rules(clean({ handMade: [{ value: "DrawerLayout", line: 3 }, { value: "fieldset", line: 4 }] }), ent))
            .toEqual(["hand-made-layout", "hand-made-layout"])
        expect(evaluateDrawerBody(clean({ handMade: [{ value: "fieldset", line: 4 }] }), ent)[0].detail).toBe("fieldset")
        expect(rules(clean({ handMade: [{ value: "Drawer", line: 3 }] }), ent)).toEqual([])
    })

    it("body-padding: una violación por clase de padding en la raíz, con el motivo del marco", () => {
        const v = evaluateDrawerBody(clean({ rootPadding: [{ value: "p-6", line: 9 }] }), ent)
        expect(v).toHaveLength(1)
        expect(v[0]).toMatchObject({ rule: "body-padding", line: 9, detail: "p-6" })
        expect(v[0].message).toContain("el marco ya lo pone")
    })

    it("multiple-frames y archetype-dynamic se hacen visibles", () => {
        expect(rules(clean({ frameCount: 2 }), ent)).toEqual(["multiple-frames"])
        expect(rules(clean({ archetypeDynamic: true }), ent)).toEqual(["archetype-dynamic"])
    })

    it("no-padding-prop: noPadding falla", () => {
        expect(rules(clean({ noPaddingUses: [{ value: "noPadding", line: 5 }] }), ent)).toEqual(["no-padding-prop"])
    })
})

describe("evaluateDrawerBody — catalog", () => {
    const ok = clean({ archetype: "catalog", sectionCount: 1, hasFormProp: true })
    it("un catálogo correcto no tiene violaciones", () => expect(rules(ok, ent)).toEqual([]))
    it("catalog-no-tabs", () => expect(rules({ ...ok, usesTabs: true }, ent)).toEqual(["catalog-no-tabs"]))
    it("catalog-section: Section.Header y los paneles de mesa también cuentan como estructura", () => {
        expect(rules({ ...ok, sectionCount: 0 }, ent)).toEqual(["catalog-section"])
        expect(rules({ ...ok, sectionCount: 0, sectionHeaderCount: 1 }, ent)).toEqual([])
        expect(rules({ ...ok, sectionCount: 0, usesWorkbenchPanes: true }, ent)).toEqual([])
    })
    it("catalog-form", () => expect(rules({ ...ok, hasFormProp: false }, ent)).toEqual(["catalog-form"]))
})

describe("evaluateDrawerBody — master", () => {
    const ok = clean({ archetype: "master", usesTabs: true, tabCount: 3, formTabCount: 1, hasFormProp: true })
    it("un master correcto no tiene violaciones", () => expect(rules(ok, ent)).toEqual([]))
    it("master-tabs: sin EntityDrawer.Tabs", () => expect(rules({ ...ok, usesTabs: false, tabCount: null, formTabCount: null }, ent)).toEqual(["master-tabs"]))
    it("master-tab-count: una sola pestaña falla; no resoluble (null) no falla", () => {
        expect(rules({ ...ok, tabCount: 1 }, ent)).toEqual(["master-tab-count"])
        expect(rules({ ...ok, tabCount: null, formTabCount: null }, ent)).toEqual([])
    })
    it("tabs-unresolved: pestañas ilegibles se hacen visibles en vez de pasar en silencio", () => {
        expect(rules({ ...ok, tabsUnresolved: true, tabCount: null, formTabCount: null }, ent)).toEqual(["tabs-unresolved"])
    })
    it("master-form-tab: con form debe haber una pestaña con form: true y forceMount; varias pestañas con form son válidas", () => {
        expect(rules({ ...ok, formTabCount: 0 }, ent)).toEqual(["master-form-tab"])
        expect(rules({ ...ok, formTabCount: 3, formTabsWithoutForceMount: 0 }, ent)).toEqual([])
        expect(rules({ ...ok, formTabCount: 2, formTabsWithoutForceMount: 1 }, ent)).toEqual(["master-form-tab"])
        expect(rules({ ...ok, hasFormProp: false, formTabCount: 0 }, ent)).toEqual([])
    })
})

describe("evaluateDrawerBody — record", () => {
    const ok = clean({ archetype: "record", sectionCount: 3, hasStatRow: true })
    it("un record correcto no tiene violaciones", () => expect(rules(ok, ent)).toEqual([]))
    it("record-stat: sin filas stat o con menos de 2 secciones", () => {
        expect(rules({ ...ok, hasStatRow: false }, ent)).toEqual(["record-stat"])
        expect(rules({ ...ok, sectionCount: 1 }, ent)).toEqual(["record-stat"])
    })
    it("record-no-form", () => expect(rules({ ...ok, hasFormProp: true }, ent)).toEqual(["record-no-form"]))
})

describe("evaluateDrawerBody — document", () => {
    const ok = clean({ usesDocumentSheet: true, hasStatusProp: true, hasContextProp: true, hasSectionsProp: true })
    it("un documento correcto no tiene violaciones", () => expect(rules(ok, doc)).toEqual([]))
    it("document-context: sin contexto, o sin sección ni colección", () => {
        expect(rules({ ...ok, hasContextProp: false }, doc)).toEqual(["document-context"])
        expect(rules({ ...ok, hasSectionsProp: false }, doc)).toEqual(["document-context"])
        expect(rules({ ...ok, hasSectionsProp: false, usesCollection: true }, doc)).toEqual([])
    })
    it("document-status", () => expect(rules({ ...ok, hasStatusProp: false }, doc)).toEqual(["document-status"]))
    it("document-no-form", () => expect(rules({ ...ok, hasFormProp: true }, doc)).toEqual(["document-no-form"]))
    it("document-origin: un registro generado por el sistema no es document", () => {
        const v = evaluateDrawerBody(ok, { kind: "document", origin: "system" })
        expect(v.map((x) => x.rule)).toEqual(["document-origin"])
        expect(v[0].message).toContain("record")
    })
    it("un DocumentDrawerShell sin DocumentSheet define sus pestañas: no se exige contexto ni estado", () => {
        expect(rules(clean({ frameTags: ["DocumentDrawerShell"] }), doc)).toEqual([])
    })
})

describe("evaluateDrawerBody — ledger", () => {
    const ok = clean({ archetype: "ledger", usesMetricStrip: true, usesCollection: true })
    const led: BodyContext = { kind: "ledger", origin: "user" }
    it("un libro correcto no tiene violaciones", () => expect(rules(ok, led)).toEqual([]))
    it("ledger-shape: sin Collection o con form falla; MetricStrip es opcional (solo con totales)", () => {
        expect(rules({ ...ok, usesCollection: false }, led)).toEqual(["ledger-shape"])
        expect(rules({ ...ok, hasFormProp: true }, led)).toEqual(["ledger-shape"])
        expect(rules({ ...ok, usesMetricStrip: false }, led)).toEqual([])
    })
})
