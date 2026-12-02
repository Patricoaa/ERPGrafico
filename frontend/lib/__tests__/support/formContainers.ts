import type ts from "typescript"
import { classTokens, lineOf, openingOf, parseTsx, tagText, walk } from "./tsxAst"

/**
 * Contenedores de campos de formulario y su ritmo (ADR-0172 §1 y §5). Un contenedor es un elemento
 * cuyo `className` literal apila (`space-y-N`, `flex-col` + `gap-N`) o grilla (`grid-cols-N`) y cuyo
 * subárbol contiene un campo `Labeled*`. Antes de la fase 1 la escala vigente es: entre campos
 * `space-y-4` / `gap-4` (16 px), entre secciones `space-y-8` (32 px), grillas de 1 a 4 columnas.
 */

export interface FieldContainer { line: number; classes: string[]; offenders: string[] }

const LABELED = /^Labeled(Input|Select|Switch|Checkbox|Container)$/
const baseOf = (token: string): string => token.slice(token.lastIndexOf(":") + 1)

function containsField(node: ts.Node): boolean {
    let found = false
    walk(node, (n) => {
        if (found) return
        const opening = openingOf(n)
        if (opening && LABELED.test(tagText(opening))) found = true
    })
    return found
}

function offendersOf(tokens: string[]): string[] {
    const out: string[] = []
    for (const token of tokens) {
        const base = baseOf(token)
        const spaceY = /^space-y-(\d+)$/.exec(base)
        const gap = /^gap(?:-[xy])?-(\d+)$/.exec(base)
        const cols = /^grid-cols-(\d+)$/.exec(base)
        if (spaceY && ![4, 8].includes(Number(spaceY[1]))) out.push(token)
        else if (gap && Number(gap[1]) !== 4) out.push(token)
        else if (cols && ![1, 2, 3, 4].includes(Number(cols[1]))) out.push(token)
    }
    return out
}

export function findFieldContainers(source: string): FieldContainer[] {
    const sf = parseTsx(source)
    const out: FieldContainer[] = []
    walk(sf, (node) => {
        const opening = openingOf(node)
        if (!opening) return
        const tokens = classTokens(opening)
        if (!tokens.length) return
        const bases = tokens.map(baseOf)
        const stacks = bases.some((t) => /^space-y-\d+$/.test(t))
        const grids = bases.some((t) => /^grid-cols-\d+$/.test(t))
        const flexColGap = bases.includes("flex-col") && bases.some((t) => /^gap(?:-[xy])?-\d+$/.test(t))
        if (!(stacks || grids || flexColGap) || !containsField(node)) return
        out.push({ line: lineOf(sf, opening), classes: tokens, offenders: offendersOf(tokens) })
    })
    return out
}
