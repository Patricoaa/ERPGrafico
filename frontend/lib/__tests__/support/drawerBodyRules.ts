import type { DrawerBodyFacts } from "./drawerBodyFacts"

/**
 * Reglas del cuerpo de un drawer por arquetipo (ADR-0172 §5; reglas acordadas en el issue #441).
 * Cada mensaje empieza con el id de la regla y termina con la corrección.
 */

export type RuleId =
    | "multiple-frames" | "archetype-dynamic" | "escape-prop" | "hand-made-layout" | "body-padding" | "no-padding-prop"
    | "catalog-no-tabs" | "catalog-section" | "catalog-form"
    | "master-tabs" | "tabs-unresolved" | "master-tab-count" | "master-form-tab"
    | "document-context" | "document-status" | "document-no-form" | "document-origin"
    | "record-stat" | "record-no-form" | "ledger-shape"

/** `detail` distingue varias violaciones de la misma regla en un archivo (la clase, la prop o la etiqueta). */
export interface Violation { rule: RuleId; line: number | null; message: string; detail?: string }
export interface BodyContext { kind: "entity" | "document" | "ledger"; origin: "user" | "system" }

const v = (rule: RuleId, line: number | null, message: string, detail?: string): Violation => ({ rule, line, message: `${rule}: ${message}`, ...(detail ? { detail } : {}) })

function commonRules(f: DrawerBodyFacts): Violation[] {
    return [
        ...(f.frameCount > 1 ? [v("multiple-frames", null, `el archivo monta ${f.frameCount} EntityDrawer y sus hechos se mezclarían; sepáralos en archivos distintos`)] : []),
        ...(f.archetypeDynamic ? [v("archetype-dynamic", null, "archetype no es un literal; escríbelo como archetype=\"…\" para que el contrato lo lea")] : []),
        ...f.escapeProps.map((p) => v("escape-prop", p.line, `EntityDrawer recibe «${p.value}»; quítalo. Si el marco no alcanza, propón un bloque nuevo con un ADR`, p.value)),
        ...f.handMade.filter((h) => h.value !== "Drawer").map((h) =>
            v("hand-made-layout", h.line, `el drawer monta <${h.value}> propio; el marco ya lo pone. Quita el elemento y deja solo el contenido`, h.value)),
        ...f.rootPadding.map((p) => v("body-padding", p.line, `el cuerpo añade ${p.value} y el marco ya lo pone (--drawer-body-pad, p-6); quita la clase`, p.value)),
        ...f.noPaddingUses.map((p) => v("no-padding-prop", p.line, "noPadding no existe en el contrato: las colecciones llevan el mismo margen que el resto; quítalo")),
    ]
}

function catalogRules(f: DrawerBodyFacts): Violation[] {
    const out: Violation[] = []
    if (f.usesTabs) out.push(v("catalog-no-tabs", null, "un catálogo no lleva pestañas; usa Section, o reclasifícalo a master"))
    if (f.sectionCount + f.sectionHeaderCount < 1 && !f.usesWorkbenchPanes) out.push(v("catalog-section", null, "un catálogo arma su cuerpo con <Section>, <Section.Header> o paneles <WorkbenchPane>"))
    if (!f.hasFormProp) out.push(v("catalog-form", null, "falta form={{ id, pending }} en EntityDrawer: el pie lo pone el marco"))
    return out
}

function masterRules(f: DrawerBodyFacts): Violation[] {
    const out: Violation[] = []
    if (!f.usesTabs) out.push(v("master-tabs", null, "un master arma su cuerpo con EntityDrawer.Tabs; sin pestañas es un catalog"))
    else if (f.tabsUnresolved) out.push(v("tabs-unresolved", null, "las pestañas no se pueden leer del código (arreglo en otro archivo o armado dinámico); decláralas en este archivo para que el contrato las vea"))
    else if (f.tabCount !== null && f.tabCount < 2) out.push(v("master-tab-count", null, `un master tiene al menos 2 pestañas (tiene ${f.tabCount}); añade las que falten o reclasifícalo`))
    if (f.hasFormProp && f.formTabCount === 0) out.push(v("master-form-tab", null, "ninguna pestaña lleva form: true; la que tiene el formulario necesita form: true y forceMount: true"))
    else if (f.formTabsWithoutForceMount) out.push(v("master-form-tab", null, `${f.formTabsWithoutForceMount} pestaña(s) con form: true sin forceMount: true; el pie envía el formulario desde cualquier pestaña`))
    return out
}

function recordRules(f: DrawerBodyFacts): Violation[] {
    const out: Violation[] = []
    if (f.sectionCount < 2 || !f.hasStatRow) out.push(v("record-stat", null, "un record agrupa por origen con al menos 2 <Section> y <Section.Row variant=\"stat\">"))
    if (f.hasFormProp) out.push(v("record-no-form", null, "un record nunca es editable: quita form de EntityDrawer"))
    return out
}

function documentRules(f: DrawerBodyFacts, ctx: BodyContext): Violation[] {
    const out: Violation[] = []
    if (f.usesDocumentSheet) {
        if (!f.hasContextProp || !(f.hasSectionsProp || f.usesCollection)) {
            out.push(v("document-context", null, "una ficha documental lleva context y al menos una sección o colección; solo contexto es una ficha plana"))
        }
        if (!f.hasStatusProp) out.push(v("document-status", null, "DocumentSheet pide status para mostrar el StatusBadge"))
    }
    if (f.hasFormProp) out.push(v("document-no-form", null, "un documento no tiene formulario propio; se edita en su wizard"))
    if (ctx.origin === "system") out.push(v("document-origin", null, "es un registro generado por el sistema: usa el arquetipo record"))
    return out
}

function ledgerRules(f: DrawerBodyFacts): Violation[] {
    if (f.usesCollection && !f.hasFormProp) return []
    return [v("ledger-shape", null, "un libro es una Collection sin form (con MetricStrip si muestra totales)")]
}

export function evaluateDrawerBody(facts: DrawerBodyFacts, ctx: BodyContext): Violation[] {
    const out = commonRules(facts)
    if (facts.archetype === "catalog") out.push(...catalogRules(facts))
    if (facts.archetype === "master") out.push(...masterRules(facts))
    if (facts.archetype === "record") out.push(...recordRules(facts))
    if (ctx.kind === "document") out.push(...documentRules(facts, ctx))
    if (ctx.kind === "ledger") out.push(...ledgerRules(facts))
    return out
}
