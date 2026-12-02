import ts from "typescript"
import { classTokens, lineOf, openingOf, parseTsx, tagText, walk } from "./tsxAst"

/**
 * Contenedores de campos de formulario y su ritmo (ADR-0172 §1 y §5). Un contenedor es un elemento
 * cuyo `className` literal apila (`space-y-N`, `flex-col` + `gap-N`) o grilla (`grid-cols-N`) y cuyo
 * subárbol contiene un campo `Labeled*`. Antes de la fase 1 la escala vigente es: entre campos
 * `space-y-4` / `gap-4` (16 px), entre secciones `space-y-8` (32 px), grillas de 1 a 4 columnas.
 */

export interface FieldContainer { line: number; classes: string[]; offenders: string[] }

const FIELD_TAG = /^(?:Labeled(?:Input|Select|Switch|Checkbox|Container)|AccountField|FormControl|[A-Za-z]*Selector|[A-Za-z]*DateInput)$/
/** Un campo debe estar a lo sumo a este número de elementos JSX del contenedor; más lejos es un envoltorio de página. */
const MAX_FIELD_DEPTH = 3
const baseOf = (token: string): string => token.slice(token.lastIndexOf(":") + 1)
const NUM = String.raw`\d+(?:\.\d+)?`

/** Nombres locales de campos importados con alias (`import { LabeledInput as LI }`). */
function fieldAliases(sf: ts.SourceFile): Set<string> {
    const out = new Set<string>()
    for (const st of sf.statements) {
        if (!ts.isImportDeclaration(st) || !st.importClause?.namedBindings || !ts.isNamedImports(st.importClause.namedBindings)) continue
        for (const el of st.importClause.namedBindings.elements) {
            if (el.propertyName && FIELD_TAG.test(el.propertyName.text)) out.add(el.name.text)
        }
    }
    return out
}

function hasFieldNear(node: ts.Node, aliases: Set<string>): boolean {
    let found = false
    const visit = (n: ts.Node, depth: number) => {
        if (found) return
        const opening = openingOf(n)
        let next = depth
        if (opening) {
            next = depth + 1
            const tag = tagText(opening)
            if (next > 1 && next <= MAX_FIELD_DEPTH + 1 && (FIELD_TAG.test(tag) || aliases.has(tag))) { found = true; return }
            if (next > MAX_FIELD_DEPTH + 1) return
        }
        ts.forEachChild(n, (c) => visit(c, next))
    }
    visit(node, 0)
    return found
}

function offendersOf(tokens: string[]): string[] {
    const out: string[] = []
    for (const token of tokens) {
        const base = baseOf(token)
        const spaceY = new RegExp(`^space-y-(${NUM}|\\[.*\\])$`).exec(base)
        const gap = new RegExp(`^gap(?:-[xy])?-(${NUM}|\\[.*\\])$`).exec(base)
        const cols = /^grid-cols-(\d+)$/.exec(base)
        if (spaceY && !["4", "8"].includes(spaceY[1])) out.push(token)
        else if (gap && gap[1] !== "4") out.push(token)
        else if (cols && ![1, 2, 3, 4, 12].includes(Number(cols[1]))) out.push(token)
    }
    return out
}

export function findFieldContainers(source: string): FieldContainer[] {
    const sf = parseTsx(source)
    const aliases = fieldAliases(sf)
    const out: FieldContainer[] = []
    walk(sf, (node) => {
        const opening = openingOf(node)
        if (!opening) return
        const tokens = classTokens(opening)
        if (!tokens.length) return
        const bases = tokens.map(baseOf)
        const stacks = bases.some((t) => /^space-y-/.test(t))
        const grids = bases.some((t) => /^grid-cols-\d+$/.test(t))
        const gapped = bases.some((t) => /^gap(?:-[xy])?-/.test(t)) && bases.some((t) => t === "grid" || t === "flex" || t === "flex-col")
        if (!(stacks || grids || gapped) || !hasFieldNear(node, aliases)) return
        out.push({ line: lineOf(sf, opening), classes: tokens, offenders: offendersOf(tokens) })
    })
    return out
}
