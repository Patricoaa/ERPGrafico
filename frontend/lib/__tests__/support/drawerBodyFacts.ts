import ts from "typescript"
import { attrOf, classTokens, lineOf, openingOf, parseTsx, propName, tagText, walk, type JsxOpening } from "./tsxAst"

/**
 * Hechos del cuerpo de un drawer, leídos del código fuente con el compilador de TypeScript
 * (ADR-0172 §5). No decide nada: `drawerBodyRules` los compara con la forma de cada arquetipo.
 */

export interface Located<T = string> { value: T; line: number }

export interface DrawerBodyFacts {
    archetype: "catalog" | "master" | "record" | "ledger" | null
    frameTags: string[]
    escapeProps: Located[]
    handMade: Located[]
    usesTabs: boolean
    /** null = las pestañas no se pueden resolver estáticamente. */
    tabCount: number | null
    formTabCount: number | null
    /** Cantidad de `<EntityDrawer>` en el archivo: con más de uno los hechos se mezclarían. */
    frameCount: number
    /** `archetype` existe pero no es un literal de cadena. */
    archetypeDynamic: boolean
    /** Hay `EntityDrawer.Tabs` pero su arreglo no se pudo leer del código. */
    tabsUnresolved: boolean
    /** Pestañas con `form: true` que no declaran `forceMount: true`. */
    formTabsWithoutForceMount: number | null
    hasFormProp: boolean
    sectionCount: number
    /** <Section.Header>: un catálogo puede estructurarse solo con encabezados. */
    sectionHeaderCount: number
    /** `<WorkbenchPane>` en el archivo o como raíz de un componente hijo (ADR-0264). */
    usesWorkbenchPanes: boolean
    hasStatRow: boolean
    hasContextProp: boolean
    hasSectionsProp: boolean
    hasStatusProp: boolean
    usesDocumentSheet: boolean
    usesCollection: boolean
    usesMetricStrip: boolean
    noPaddingUses: Located[]
    rootPadding: Located[]
}

const FRAME_TAGS = new Set([
    "EntityDrawer", "DocumentSheet", "DocumentDrawerShell", "OrderSheet", "InvoiceSheet", "PaymentSheet",
    "BankStatementSheet", "POSSessionSheet", "AccountingPeriodSheet", "F29DeclarationSheet",
])
const ESCAPE_PROPS = new Set(["className", "headerActions", "footer", "contentClassName"])
const HAND_MADE_TAGS = new Set(["Drawer", "DrawerLayout", "fieldset"])
/** Proveedores sin DOM propio: la raíz real del cuerpo es su primer hijo elemento. */
const TRANSPARENT_TAGS = new Set(["Form", "FormProvider", "Fragment", "Suspense", "TooltipProvider"])
const PADDING_TOKEN = /^(?:[a-z0-9-]+:)*p[xytblrse]?-\d/
const ARCHETYPES = ["catalog", "master", "record", "ledger"] as const


/** Función local del mismo archivo (declaración o `const f = (...) => ...`). */
function findLocalFunction(sf: ts.SourceFile, name: string): ts.FunctionLikeDeclaration | null {
    let found: ts.FunctionLikeDeclaration | null = null
    walk(sf, (n) => {
        if (found) return
        if (ts.isFunctionDeclaration(n) && n.name?.text === name) found = n
        else if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === name && n.initializer
            && (ts.isArrowFunction(n.initializer) || ts.isFunctionExpression(n.initializer))) found = n.initializer
    })
    return found
}

/** Expresiones devueltas por una función: el cuerpo de una flecha o cada `return`. */
function returnedExpressions(fn: ts.FunctionLikeDeclaration): ts.Expression[] {
    if (!fn.body) return []
    if (!ts.isBlock(fn.body)) return [fn.body]
    const out: ts.Expression[] = []
    const visit = (n: ts.Node) => {
        if (ts.isReturnStatement(n)) { if (n.expression) out.push(n.expression) }
        else if (!ts.isFunctionLike(n)) ts.forEachChild(n, visit)
    }
    ts.forEachChild(fn.body, visit)
    return out
}

function resolveArray(sf: ts.SourceFile, expr: ts.Expression | undefined, depth = 0): ts.ArrayLiteralExpression | null {
    if (!expr || depth > 4) return null
    if (ts.isArrayLiteralExpression(expr)) return expr
    if (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr) || ts.isSatisfiesExpression(expr)) return resolveArray(sf, expr.expression, depth + 1)
    if (ts.isIdentifier(expr)) {
        let found: ts.Expression | undefined
        walk(sf, (n) => {
            if (!found && ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === expr.text) found = n.initializer
        })
        return resolveArray(sf, found, depth + 1)
    }
    if (ts.isCallExpression(expr) && ts.isIdentifier(expr.expression) && expr.expression.text !== "useMemo") {
        const fn = findLocalFunction(sf, expr.expression.text)
        if (fn) for (const r of returnedExpressions(fn)) { const arr = resolveArray(sf, r, depth + 1); if (arr) return arr }
    }
    if (ts.isCallExpression(expr) && ts.isIdentifier(expr.expression) && expr.expression.text === "useMemo") {
        const fn = expr.arguments[0]
        if (fn && ts.isArrowFunction(fn)) {
            if (!ts.isBlock(fn.body)) return resolveArray(sf, fn.body, depth + 1)
            for (const stmt of fn.body.statements) if (ts.isReturnStatement(stmt)) return resolveArray(sf, stmt.expression, depth + 1)
        }
    }
    return null
}

/** Arreglos literales dentro de una expresión condicional (`cond ? [..] : []`, `cond && [..]`). */
function arraysIn(expr: ts.Expression): ts.ArrayLiteralExpression[] {
    if (ts.isArrayLiteralExpression(expr)) return [expr]
    if (ts.isParenthesizedExpression(expr)) return arraysIn(expr.expression)
    if (ts.isConditionalExpression(expr)) return [...arraysIn(expr.whenTrue), ...arraysIn(expr.whenFalse)]
    if (ts.isBinaryExpression(expr)) return [...arraysIn(expr.left), ...arraysIn(expr.right)]
    return []
}

/** Pestañas de un array resuelto: objetos literales y otras entradas que cuentan como una. null si hay un spread no resoluble. */
function readTabs(arr: ts.ArrayLiteralExpression): { count: number; objects: ts.ObjectLiteralExpression[] } | null {
    let count = 0
    const objects: ts.ObjectLiteralExpression[] = []
    for (const el of arr.elements) {
        if (ts.isObjectLiteralExpression(el)) { count++; objects.push(el); continue }
        if (ts.isSpreadElement(el)) {
            if (ts.isObjectLiteralExpression(el.expression) || ts.isCallExpression(el.expression)) { count++; continue }
            const nested = arraysIn(el.expression)
            if (!nested.length) return null
            // Una rama condicional puede no existir: se cuentan las pestañas de la rama que más tiene.
            const reads = nested.map(readTabs)
            const found = reads.filter((r): r is NonNullable<typeof r> => r !== null)
            if (found.length !== reads.length) return null
            const best = found.reduce((a, b) => (b.count > a.count ? b : a))
            count += best.count
            objects.push(...found.flatMap((r) => r.objects))
            continue
        }
        count++
    }
    return { count, objects }
}


/** name → especificador de los imports relativos o con alias (`./`, `../`, `@/`). */
function localImports(sf: ts.SourceFile): Map<string, string> {
    const out = new Map<string, string>()
    for (const st of sf.statements) {
        if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier)) continue
        const spec = st.moduleSpecifier.text
        if (!/^(\.{1,2}\/|@\/)/.test(spec)) continue
        const clause = st.importClause
        if (clause?.name) out.set(clause.name.text, spec)
        if (clause?.namedBindings && ts.isNamedImports(clause.namedBindings)) {
            for (const el of clause.namedBindings.elements) out.set(el.name.text, spec)
        }
    }
    return out
}

function expandFunctionRoots(
    fn: ts.FunctionLikeDeclaration,
    targetSf: ts.SourceFile,
    resolve: ImportResolver | undefined,
    depth: number,
    selfTag: string,
): JsxOpening[] {
    const roots: JsxOpening[] = []
    for (const r of returnedExpressions(fn)) rootsOf(r, targetSf, roots)
    const out: JsxOpening[] = []
    for (const root of roots) {
        const nextTag = tagText(root)
        const nested = nextTag === selfTag ? [] : childRoots(nextTag, targetSf, resolve, depth + 1)
        out.push(...(nested.length ? nested : [root]))
    }
    return out
}

/** Raíces JSX de un componente hijo (local en el mismo archivo o importado, hasta 2 niveles). */
function childRoots(tag: string, sf: ts.SourceFile, resolve: ImportResolver | undefined, depth: number): JsxOpening[] {
    if (depth > 2 || !/^[A-Z]/.test(tag) || tag.includes(".")) return []
    const localFn = findLocalFunction(sf, tag)
    if (localFn) return expandFunctionRoots(localFn, sf, resolve, depth, tag)
    if (!resolve) return []
    const spec = localImports(sf).get(tag)
    const text = spec ? resolve(spec) : null
    if (!text) return []
    const csf = parseTsx(text)
    const fn = findLocalFunction(csf, tag)
    return fn ? expandFunctionRoots(fn, csf, resolve, depth, tag) : []
}

/** Primeros elementos JSX alcanzables desde una expresión de cuerpo (ramas de `?:`/`&&`, `return`, paréntesis). */
function rootsOf(node: ts.Node | undefined, sf: ts.SourceFile, out: JsxOpening[] = [], depth = 0): JsxOpening[] {
    if (!node || depth > 4) return out
    if (ts.isJsxFragment(node)) {
        const first = node.children.find((c) => openingOf(c) !== null)
        if (first) rootsOf(first, sf, out, depth)
        return out
    }
    const opening = openingOf(node)
    if (opening) {
        const tag = tagText(opening)
        if (TRANSPARENT_TAGS.has(tag) && ts.isJsxElement(node)) {
            const first = node.children.find((c) => openingOf(c) !== null || ts.isJsxExpression(c))
            if (first) rootsOf(first, sf, out, depth)
        } else if (tag !== "EntityDrawer.Tabs") out.push(opening)
        return out
    }
    if (ts.isJsxExpression(node) || ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) return rootsOf(node.expression, sf, out, depth)
    if (ts.isConditionalExpression(node)) { rootsOf(node.whenTrue, sf, out, depth); rootsOf(node.whenFalse, sf, out, depth); return out }
    if (ts.isBinaryExpression(node)) {
        const op = node.operatorToken.kind
        if (op === ts.SyntaxKind.AmpersandAmpersandToken) return rootsOf(node.right, sf, out, depth)
        if (op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken) { rootsOf(node.left, sf, out, depth); return rootsOf(node.right, sf, out, depth) }
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        const fn = findLocalFunction(sf, node.expression.text)
        if (fn) for (const r of returnedExpressions(fn)) rootsOf(r, sf, out, depth + 1)
        return out
    }
    if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
        if (!ts.isBlock(node.body)) return rootsOf(node.body, sf, out, depth)
        const visit = (n: ts.Node) => {
            if (ts.isReturnStatement(n)) rootsOf(n.expression, sf, out, depth)
            else if (!ts.isFunctionLike(n)) ts.forEachChild(n, visit)
        }
        ts.forEachChild(node.body, visit)
    }
    return out
}

export type ImportResolver = (specifier: string) => string | null

export function parseDrawerBody(source: string, resolve?: ImportResolver): DrawerBodyFacts {
    const sf = parseTsx(source)
    const facts: DrawerBodyFacts = {
        archetype: null, frameTags: [], escapeProps: [], handMade: [], usesTabs: false, tabsUnresolved: false, frameCount: 0, archetypeDynamic: false, tabCount: null, formTabCount: null,
        hasFormProp: false, sectionCount: 0, sectionHeaderCount: 0, usesWorkbenchPanes: false, formTabsWithoutForceMount: null, hasStatRow: false, hasContextProp: false, hasSectionsProp: false,
        hasStatusProp: false, usesDocumentSheet: false, usesCollection: false, usesMetricStrip: false,
        noPaddingUses: [], rootPadding: [],
    }
    const frameTags = new Set<string>()
    const tags = new Set<string>()
    const roots: JsxOpening[] = []
    const tabCounts: number[] = []
    const formCounts: number[] = []
    const noForceMount: number[] = []

    walk(sf, (node) => {
        if (ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) {
            if (propName(node) === "noPadding") facts.noPaddingUses.push({ value: "noPadding", line: lineOf(sf, node) })
        }
        const opening = openingOf(node)
        if (!opening) return
        const tag = tagText(opening)
        tags.add(tag)
        if (FRAME_TAGS.has(tag)) frameTags.add(tag)
        if (HAND_MADE_TAGS.has(tag)) facts.handMade.push({ value: tag, line: lineOf(sf, opening) })
        if (attrOf(opening, "noPadding")) facts.noPaddingUses.push({ value: "noPadding", line: lineOf(sf, opening) })
        if (tag === "Section") facts.sectionCount++
        if (tag === "Section.Header") facts.sectionHeaderCount++
        if (tag === "Section.Row") {
            const variant = attrOf(opening, "variant")?.initializer
            if (variant && ts.isStringLiteral(variant) && variant.text === "stat") facts.hasStatRow = true
        }
        if (tag === "Collection" || tag.startsWith("Collection.")) facts.usesCollection = true
        if (tag === "MetricStrip" || tag.endsWith("SummaryPanel")) facts.usesMetricStrip = true
        if (tag === "DocumentSheet") {
            facts.usesDocumentSheet = true
            if (attrOf(opening, "context")) facts.hasContextProp = true
            if (attrOf(opening, "sections")) facts.hasSectionsProp = true
            if (attrOf(opening, "status")) facts.hasStatusProp = true
        }
        if (tag === "EntityDrawer") {
            facts.frameCount++
            const raw = attrOf(opening, "archetype")?.initializer
            const archetype = raw && ts.isJsxExpression(raw) && raw.expression && ts.isStringLiteralLike(raw.expression) ? raw.expression : raw
            if (archetype && ts.isStringLiteralLike(archetype) && (ARCHETYPES as readonly string[]).includes(archetype.text)) {
                facts.archetype = archetype.text as DrawerBodyFacts["archetype"]
            } else if (raw) facts.archetypeDynamic = true
            if (attrOf(opening, "form")) facts.hasFormProp = true
            for (const attr of opening.attributes.properties) {
                if (ts.isJsxAttribute(attr) && ESCAPE_PROPS.has(attr.name.getText())) {
                    facts.escapeProps.push({ value: attr.name.getText(), line: lineOf(sf, attr) })
                }
            }
            if (ts.isJsxElement(node)) for (const child of node.children) roots.push(...rootsOf(child, sf))
        }
        if (tag === "EntityDrawer.Tabs" || tag === "DocumentDrawerShell") {
            if (tag === "EntityDrawer.Tabs") facts.usesTabs = true
            const attr = attrOf(opening, "tabs")?.initializer
            const expr = attr && ts.isJsxExpression(attr) ? attr.expression : undefined
            const tabs = (() => { const arr = resolveArray(sf, expr); return arr ? readTabs(arr) : null })()
            if (tabs) {
                if (tag === "EntityDrawer.Tabs") {
                    tabCounts.push(tabs.count)
                    const isTrue = (o: ts.ObjectLiteralExpression, name: string) => o.properties.some((p) =>
                        ts.isPropertyAssignment(p) && propName(p) === name && p.initializer.kind === ts.SyntaxKind.TrueKeyword)
                    const formTabs = tabs.objects.filter((o) => isTrue(o, "form"))
                    formCounts.push(formTabs.length)
                    noForceMount.push(formTabs.filter((o) => !isTrue(o, "forceMount")).length)
                }
                for (const obj of tabs.objects) {
                    const cls = obj.properties.find((p) => ts.isPropertyAssignment(p) && propName(p) === "className")
                    if (cls) facts.escapeProps.push({ value: "tab-className", line: lineOf(sf, cls) })
                    const content = obj.properties.find((p) => ts.isPropertyAssignment(p) && propName(p) === "content")
                    if (content && ts.isPropertyAssignment(content)) roots.push(...rootsOf(content.initializer, sf))
                }
            } else if (tag === "EntityDrawer.Tabs") {
                facts.tabsUnresolved = true
            }
        }
    })

    facts.frameTags = [...frameTags]
    facts.usesWorkbenchPanes = [...tags].some((tag) => tag === "WorkbenchPane" || childRoots(tag, sf, resolve, 1).some((r) => tagText(r) === "WorkbenchPane"))
    facts.tabCount = tabCounts.length ? Math.max(...tabCounts) : null
    facts.formTabCount = formCounts.length ? Math.max(...formCounts) : null
    facts.formTabsWithoutForceMount = noForceMount.length ? Math.max(...noForceMount) : null
    for (const root of roots) {
        const line = lineOf(sf, root)
        const kids = childRoots(tagText(root), sf, resolve, 1)
        for (const r of kids.length ? kids : [root]) {
            for (const token of classTokens(r)) {
                if (PADDING_TOKEN.test(token)) facts.rootPadding.push({ value: token, line })
            }
        }
    }
    return facts
}
