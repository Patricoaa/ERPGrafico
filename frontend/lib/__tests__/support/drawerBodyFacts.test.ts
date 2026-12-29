import { describe, expect, it } from "vitest"
import { parseDrawerBody } from "./drawerBodyFacts"

const wrap = (jsx: string, before = "") => `${before}\nexport function Drawer() {\n  return (\n${jsx}\n  )\n}\n`

describe("parseDrawerBody", () => {
    it("reads archetype and frame tag", () => {
        const f = parseDrawerBody(wrap(`<EntityDrawer archetype="master" label="x">{() => <div />}</EntityDrawer>`))
        expect(f.archetype).toBe("master")
        expect(f.frameTags).toContain("EntityDrawer")
    })

    it("counts tabs written inline, including a spread helper call", () => {
        const f = parseDrawerBody(wrap(`<EntityDrawer archetype="master"><EntityDrawer.Tabs tabs={[
            { value: "a", label: "A", content: <div /> },
            { value: "b", label: "B", content: <div /> },
            { ...relationsTab("x", 1) },
        ]} /></EntityDrawer>`))
        expect(f.usesTabs).toBe(true)
        expect(f.tabCount).toBe(3)
    })

    it("resolves a tabs array declared in a const", () => {
        const f = parseDrawerBody(wrap(
            `<EntityDrawer archetype="master"><EntityDrawer.Tabs tabs={tabs} /></EntityDrawer>`,
            `const tabs = [{ value: "a", label: "A", content: null }, { value: "b", label: "B", content: null }]`,
        ))
        expect(f.tabCount).toBe(2)
    })

    it("returns null when tabs cannot be resolved", () => {
        const f = parseDrawerBody(wrap(`<EntityDrawer archetype="master"><EntityDrawer.Tabs tabs={buildTabs(x)} /></EntityDrawer>`))
        expect(f.usesTabs).toBe(true)
        expect(f.tabCount).toBeNull()
        expect(f.formTabCount).toBeNull()
    })

    it("counts form tabs", () => {
        const f = parseDrawerBody(wrap(`<EntityDrawer archetype="master"><EntityDrawer.Tabs tabs={[
            { value: "a", label: "A", form: true, forceMount: true, content: <div /> },
            { value: "b", label: "B", content: <div /> },
        ]} /></EntityDrawer>`))
        expect(f.formTabCount).toBe(1)
    })

    it("counts Section.Header apart from Section", () => {
        const f = parseDrawerBody(wrap(`<EntityDrawer archetype="catalog"><Section.Header title="A" /><Section.Header title="B" /></EntityDrawer>`))
        expect(f.sectionCount).toBe(0)
        expect(f.sectionHeaderCount).toBe(2)
    })

    it("counts form tabs that miss forceMount", () => {
        const f = parseDrawerBody(wrap(`<EntityDrawer archetype="master"><EntityDrawer.Tabs tabs={[
            { value: "a", label: "A", form: true, forceMount: true, content: null },
            { value: "b", label: "B", form: true, content: null },
        ]} /></EntityDrawer>`))
        expect(f.formTabCount).toBe(2)
        expect(f.formTabsWithoutForceMount).toBe(1)
    })

    it("reads padding on the body root in both branches", () => {
        const f = parseDrawerBody(wrap(`<EntityDrawer archetype="master">{(ctx) => record
            ? <EntityDrawer.Tabs tabs={[{ value: "a", label: "A", content: <div /> }]} />
            : <div className="p-6">{renderForm(ctx)}</div>}</EntityDrawer>`))
        expect(f.rootPadding.map((p) => p.value)).toEqual(["p-6"])
        expect(f.rootPadding[0].line).toBeGreaterThan(0)
    })

    it("reads padding inside cn() and ignores dynamic class names", () => {
        const withCn = parseDrawerBody(wrap(`<EntityDrawer archetype="catalog">{() => <div className={cn("space-y-6 p-6", x && "px-2")} />}</EntityDrawer>`))
        expect(withCn.rootPadding.map((p) => p.value).sort()).toEqual(["p-6", "px-2"])
        const dynamic = parseDrawerBody(wrap(`<EntityDrawer archetype="catalog">{() => <div className={dyn} />}</EntityDrawer>`))
        expect(dynamic.rootPadding).toEqual([])
    })

    it("reads padding on a tab's content root", () => {
        const f = parseDrawerBody(wrap(`<EntityDrawer archetype="master"><EntityDrawer.Tabs tabs={[
            { value: "c", label: "C", content: <div className="p-6">x</div> },
        ]} /></EntityDrawer>`))
        expect(f.rootPadding.map((p) => p.value)).toEqual(["p-6"])
    })

    it("descends through transparent providers to the real root element", () => {
        const f = parseDrawerBody(wrap(`<EntityDrawer archetype="catalog"><Form {...form}><form id="f" className="space-y-6 p-4"><div className="p-2" /></form></Form></EntityDrawer>`))
        expect(f.rootPadding.map((p) => p.value)).toEqual(["p-4"])
    })

    it("does not count padding on nested elements", () => {
        const f = parseDrawerBody(wrap(`<EntityDrawer archetype="catalog">{() => <div className="space-y-4"><div className="p-4" /></div>}</EntityDrawer>`))
        expect(f.rootPadding).toEqual([])
    })

    it("finds noPadding and hand-made layout", () => {
        const f = parseDrawerBody(wrap(`<EntityDrawer archetype="master"><DrawerLayout><fieldset /></DrawerLayout><EntityDrawer.Tabs tabs={[
            { value: "c", label: "C", noPadding: true, content: null },
        ]} /></EntityDrawer>`))
        expect(f.noPaddingUses).toHaveLength(1)
        expect(f.handMade.map((h) => h.value).sort()).toEqual(["DrawerLayout", "fieldset"])
    })

    it("finds noPadding as a JSX attribute", () => {
        const f = parseDrawerBody(wrap(`<DrawerLayout noPadding><div /></DrawerLayout>`))
        expect(f.noPaddingUses).toHaveLength(1)
    })

    it("detects stat rows, sections, collections and escape props", () => {
        const f = parseDrawerBody(wrap(`<EntityDrawer archetype="record" className="x" form={{ id: "f" }}>
            <Section title="A"><Section.Row variant="stat" title="t" value="v" /></Section>
            <Section title="B" />
            <Collection.Root />
            <MetricStrip />
        </EntityDrawer>`))
        expect(f.sectionCount).toBe(2)
        expect(f.hasStatRow).toBe(true)
        expect(f.usesCollection).toBe(true)
        expect(f.usesMetricStrip).toBe(true)
        expect(f.hasFormProp).toBe(true)
        expect(f.escapeProps.map((e) => e.value)).toEqual(["className"])
    })

    it("reads DocumentSheet props", () => {
        const f = parseDrawerBody(wrap(`<DocumentSheet label="x" status={s} context={[]} sections={[]} />`))
        expect(f.usesDocumentSheet).toBe(true)
        expect(f.hasContextProp).toBe(true)
        expect(f.hasSectionsProp).toBe(true)
        expect(f.hasStatusProp).toBe(true)
        expect(f.frameTags).toContain("DocumentSheet")
    })

    it("pt-/pb-/pl-/pr- en la raíz también cuentan como padding", () => {
        const f = parseDrawerBody(wrap(`<EntityDrawer archetype="catalog">{() => <div className="space-y-4 pt-6 md:pb-8 ps-2" />}</EntityDrawer>`))
        expect(f.rootPadding.map((p) => p.value).sort()).toEqual(["md:pb-8", "ps-2", "pt-6"])
    })

    it("el className de una pestaña es un escape (tab-className)", () => {
        const f = parseDrawerBody(wrap(`<EntityDrawer archetype="master"><EntityDrawer.Tabs tabs={[
            { value: "a", label: "A", className: "pt-6 px-6", content: null },
        ]} /></EntityDrawer>`))
        expect(f.escapeProps.map((e) => e.value)).toEqual(["tab-className"])
        expect(f.escapeProps[0].line).toBeGreaterThan(0)
    })

    it("un panel de resumen *SummaryPanel cuenta como MetricStrip", () => {
        const f = parseDrawerBody(wrap(`<EntityDrawer archetype="ledger"><LedgerSummaryPanel x={1} /></EntityDrawer>`))
        expect(f.usesMetricStrip).toBe(true)
    })

    it("pestañas con spread condicional: cuenta las literales y las del spread", () => {
        const f = parseDrawerBody(wrap(`<EntityDrawer archetype="master"><EntityDrawer.Tabs tabs={[
            { value: "a", label: "A", content: <div className="p-6" /> },
            ...(rec?.id ? [{ value: "b", label: "B", form: true, content: <div /> }, { ...relationsTab("x", 1) }] : []),
        ]} /></EntityDrawer>`))
        expect(f.tabCount).toBe(3)
        expect(f.formTabCount).toBe(1)
        expect(f.tabsUnresolved).toBe(false)
        expect(f.rootPadding.map((p) => p.value)).toEqual(["p-6"])
    })

    it("pestañas devueltas por un helper local se resuelven", () => {
        const f = parseDrawerBody(wrap(
            `<EntityDrawer archetype="master"><EntityDrawer.Tabs tabs={makeTabs(false)} /></EntityDrawer>`,
            `const makeTabs = (locked: boolean): Tab[] => [{ value: "a", label: "A", content: <div className="px-4" /> }, { value: "b", label: "B", content: null }]`,
        ))
        expect(f.tabCount).toBe(2)
        expect(f.tabsUnresolved).toBe(false)
        expect(f.rootPadding.map((p) => p.value)).toEqual(["px-4"])
    })

    it("pestañas que no se pueden resolver se marcan tabsUnresolved", () => {
        const f = parseDrawerBody(wrap(`<EntityDrawer archetype="master"><EntityDrawer.Tabs tabs={useBuiltTabs()} /></EntityDrawer>`))
        expect(f.tabCount).toBeNull()
        expect(f.tabsUnresolved).toBe(true)
    })

    it("sigue funciones renderX locales del mismo archivo", () => {
        const f = parseDrawerBody(wrap(
            `<EntityDrawer archetype="catalog">{(ctx) => renderForm(ctx)}</EntityDrawer>`,
            `function renderForm(ctx: Ctx) { return <div className="p-6 space-y-4" /> }`,
        ))
        expect(f.rootPadding.map((p) => p.value)).toEqual(["p-6"])
    })

    it("sigue ramas || y ??", () => {
        const f = parseDrawerBody(wrap(`<EntityDrawer archetype="catalog">{() => a || <div className="p-4" />}</EntityDrawer>`))
        expect(f.rootPadding.map((p) => p.value)).toEqual(["p-4"])
    })

    it("DocumentDrawerShell: lee el padding y el className de sus pestañas", () => {
        const f = parseDrawerBody(wrap(`<DocumentDrawerShell title="x" tabs={[
            { value: "a", label: "A", className: "px-6", content: <div className="p-4" /> },
        ]} />`))
        expect(f.rootPadding.map((p) => p.value)).toEqual(["p-4"])
        expect(f.escapeProps.map((e) => e.value)).toEqual(["tab-className"])
        expect(f.usesTabs).toBe(false)
    })

    it("sigue un componente hijo importado: el padding de su raíz cuenta", () => {
        const files: Record<string, string> = {
            "./ProductForm": `export function ProductForm() { return <form className="space-y-4 p-6"><div className="p-2" /></form> }`,
        }
        const f = parseDrawerBody(
            wrap(`<EntityDrawer archetype="catalog"><ProductForm /></EntityDrawer>`, `import { ProductForm } from "./ProductForm"`),
            (spec) => files[spec] ?? null,
        )
        expect(f.rootPadding.map((p) => p.value)).toEqual(["p-6"])
    })

    it("sigue hijos de hijos hasta 2 niveles y los de una pestaña", () => {
        const files: Record<string, string> = {
            "./Tab": `import { Inner } from "./Inner"\nexport function Tab() { return <Inner /> }`,
            "./Inner": `export function Inner() { return <div className="px-4" /> }`,
        }
        const f = parseDrawerBody(
            wrap(`<EntityDrawer archetype="master"><EntityDrawer.Tabs tabs={[{ value: "a", label: "A", content: <Tab /> }, { value: "b", label: "B", content: null }]} /></EntityDrawer>`, `import { Tab } from "./Tab"`),
            (spec) => files[spec] ?? null,
        )
        expect(f.rootPadding.map((p) => p.value)).toEqual(["px-4"])
    })

    it("sigue un componente hijo local del mismo archivo: el padding de su raíz cuenta", () => {
        const f = parseDrawerBody(wrap(
            `<EntityDrawer archetype="ledger"><LedgerBody /></EntityDrawer>`,
            `function LedgerBody() { return <div className="flex-1 p-6"><div className="p-2" /></div> }`,
        ))
        expect(f.rootPadding.map((p) => p.value)).toEqual(["p-6"])
    })

    it("sin resolvedor o con import no relativo, el hijo se ignora", () => {
        const f = parseDrawerBody(wrap(`<EntityDrawer archetype="catalog"><Foo /></EntityDrawer>`, `import { Foo } from "lib-externa"`), () => null)
        expect(f.rootPadding).toEqual([])
    })

    it("cuenta los marcos EntityDrawer del archivo", () => {
        const f = parseDrawerBody(wrap(`<><EntityDrawer archetype="catalog"><a /></EntityDrawer><EntityDrawer archetype="master"><b /></EntityDrawer></>`))
        expect(f.frameCount).toBe(2)
    })

    it("archetype={\"catalog\"} (literal dentro de llaves) se lee; uno calculado queda en null", () => {
        expect(parseDrawerBody(wrap(`<EntityDrawer archetype={"catalog"} />`)).archetype).toBe("catalog")
        const dyn = parseDrawerBody(wrap(`<EntityDrawer archetype={kind} />`))
        expect(dyn.archetype).toBeNull()
        expect(dyn.archetypeDynamic).toBe(true)
    })

    it("reconoce los paneles de mesa en la raíz de un componente hijo", () => {
        const body = wrap(`<EntityDrawer archetype="catalog"><div><Pane /></div></EntityDrawer>`, `import { Pane } from "./Pane"`)
        expect(parseDrawerBody(body, () => `export function Pane() { return <WorkbenchPane title="A" count={1} /> }`).usesWorkbenchPanes).toBe(true)
        expect(parseDrawerBody(body, () => `export function Pane() { return <div /> }`).usesWorkbenchPanes).toBe(false)
    })
})
