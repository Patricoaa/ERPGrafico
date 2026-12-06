import ts from "typescript"
import { attrOf, classTokens, lineOf, openingOf, parseTsx, tagText, type JsxOpening } from "./tsxAst"

/**
 * Contenedores de campos de formulario y su ritmo (ADR-0172 §1 y §5). Un contenedor es un elemento
 * cuyo `className` literal apila (`space-y-N`, `flex-col` + `gap-N`) o grilla (`grid-cols-N`) y cuyo
 * subárbol contiene un campo `Labeled*`. Antes de la fase 1 la escala vigente es: entre campos
 * `space-y-4` / `gap-4` (16 px), entre secciones `space-y-8` (32 px), grillas de 1 a 4 columnas.
 *
 * Las celdas de tabla (`<TableCell>`, `<td>`) están fuera de alcance: los controles inline dentro de
 * una tabla de líneas (`FormLineItemsTable`) usan su propio espaciado compacto
 * (`docs/20-contracts/form-layout-architecture.md` §1).
 */

export interface FieldContainer { line: number; classes: string[]; offenders: string[] }

const FIELD_TAG = /^(?:Labeled(?:Input|Select|Switch|Checkbox|Container)|AccountField|FormControl|[A-Za-z]*Selector|[A-Za-z]*DateInput)$/
const TABLE_CELL_TAGS = new Set(["TableCell", "td"])
/** Un campo debe estar a lo sumo a este número de elementos JSX del contenedor; más lejos es un envoltorio de página. */
const MAX_FIELD_DEPTH = 3
const baseOf = (token: string): string => token.slice(token.lastIndexOf(":") + 1)

function walkOutsideTableCells(node: ts.Node, visit: (n: ts.Node) => void): void {
    const opening = openingOf(node)
    if (opening && TABLE_CELL_TAGS.has(tagText(opening))) return
    visit(node)
    ts.forEachChild(node, (child) => walkOutsideTableCells(child, visit))
}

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

/**
 * `variant="inline"` es el control compacto de una celda (sin `fieldset` ni etiqueta): no es un campo de
 * formulario y no entra en la escala de campos, igual que los controles dentro de `<TableCell>`.
 */
function isInlineControl(opening: JsxOpening): boolean {
    return attrOf(opening, "variant")?.initializer?.getText() === '"inline"'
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
            if (next > 1 && next <= MAX_FIELD_DEPTH + 1 && (FIELD_TAG.test(tag) || aliases.has(tag)) && !isInlineControl(opening)) { found = true; return }
            if (next > MAX_FIELD_DEPTH + 1) return
        }
        ts.forEachChild(n, (c) => visit(c, next))
    }
    visit(node, 0)
    return found
}

/**
 * Desde la fase 1 del ADR-0172 el espaciado de un contenedor de campos lo ponen `FormStack` y `FormGrid`:
 * cualquier `space-y-*`, `gap-*` o `grid-cols-*` escrito a mano en él es una violación.
 */
function offendersOf(tokens: string[]): string[] {
    return tokens.filter((token) => {
        const base = baseOf(token)
        return /^space-y-/.test(base) || /^gap(?:-[xy])?-/.test(base) || /^grid-cols-\d+$/.test(base)
    })
}

/**
 * Un campo con un control auxiliar al lado (botón de barras, acción) vive en un solo `FormGrid.Item`
 * con su propio `flex` interno: el contrato no lo parte en dos celdas (form-layout-architecture §1).
 * Es una fila `flex` (no `flex-col`, sin grilla ni `space-y`) con un `*Button` como hijo directo.
 */
function isFieldWithAction(node: ts.Node): boolean {
    if (!ts.isJsxElement(node)) return false
    return node.children.some((child) => {
        const opening = openingOf(child)
        return opening !== null && /Button$/.test(tagText(opening))
    })
}

export function findFieldContainers(source: string): FieldContainer[] {
    const sf = parseTsx(source)
    const aliases = fieldAliases(sf)
    const out: FieldContainer[] = []
    walkOutsideTableCells(sf, (node) => {
        const opening = openingOf(node)
        if (!opening) return
        const tokens = classTokens(opening)
        if (!tokens.length) return
        const bases = tokens.map(baseOf)
        const stacks = bases.some((t) => /^space-y-/.test(t))
        const grids = bases.some((t) => /^grid-cols-\d+$/.test(t))
        const gapped = bases.some((t) => /^gap(?:-[xy])?-/.test(t)) && bases.some((t) => t === "grid" || t === "flex" || t === "flex-col")
        if (!(stacks || grids || gapped) || !hasFieldNear(node, aliases)) return
        if (gapped && !stacks && !grids && !bases.includes("flex-col") && isFieldWithAction(node)) return
        out.push({ line: lineOf(sf, opening), classes: tokens, offenders: offendersOf(tokens) })
    })
    return out
}
