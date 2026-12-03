import ts from "typescript"

/** Helpers de AST compartidos por los analizadores de las pruebas de contrato (ADR-0172). */

export type JsxOpening = ts.JsxOpeningElement | ts.JsxSelfClosingElement

export function parseTsx(source: string): ts.SourceFile {
    return ts.createSourceFile("file.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
}

/** Línea (base 1) donde empieza el nodo. */
export function lineOf(sf: ts.SourceFile, node: ts.Node): number {
    return sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1
}

export function walk(node: ts.Node, visit: (n: ts.Node) => void): void {
    visit(node)
    ts.forEachChild(node, (child) => walk(child, visit))
}

export function openingOf(node: ts.Node): JsxOpening | null {
    if (ts.isJsxElement(node)) return node.openingElement
    if (ts.isJsxSelfClosingElement(node)) return node
    return null
}

export const tagText = (opening: JsxOpening): string => opening.tagName.getText()

export function attrOf(opening: JsxOpening, name: string): ts.JsxAttribute | undefined {
    for (const attr of opening.attributes.properties) {
        if (ts.isJsxAttribute(attr) && attr.name.getText() === name) return attr
    }
    return undefined
}

/** Nombre de una propiedad de objeto literal (`a`, `"a"`) o null. */
export function propName(prop: ts.ObjectLiteralElementLike): string | null {
    if (ts.isShorthandPropertyAssignment(prop)) return prop.name.text
    if (ts.isPropertyAssignment(prop)) {
        const n = prop.name
        if (ts.isIdentifier(n) || ts.isStringLiteral(n)) return n.text
    }
    return null
}

/**
 * Literales de cadena que aporta una expresión de clases. Lee `"…"`, plantillas, `cn(…)`/`clsx(…)`
 * (todos sus argumentos), `?:`, `&&`/`||` y arrays. Un valor dinámico (variable, llamada ajena) no aporta nada.
 */
export function stringLiterals(node: ts.Node | undefined): string[] {
    if (!node) return []
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node.text]
    if (ts.isTemplateExpression(node)) return [node.head.text, ...node.templateSpans.map((s) => s.literal.text)]
    if (ts.isJsxExpression(node)) return stringLiterals(node.expression)
    if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) return stringLiterals(node.expression)
    if (ts.isCallExpression(node)) return node.arguments.flatMap((a) => stringLiterals(a))
    if (ts.isConditionalExpression(node)) return [...stringLiterals(node.whenTrue), ...stringLiterals(node.whenFalse)]
    if (ts.isBinaryExpression(node)) return [...stringLiterals(node.left), ...stringLiterals(node.right)]
    if (ts.isArrayLiteralExpression(node)) return node.elements.flatMap((e) => stringLiterals(e))
    return []
}

/** Clases literales del `className` de un elemento. */
export function classTokens(opening: JsxOpening): string[] {
    const attr = attrOf(opening, "className")
    if (!attr?.initializer) return []
    return stringLiterals(attr.initializer).flatMap((s) => s.split(/\s+/)).filter(Boolean)
}
