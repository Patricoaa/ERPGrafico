import { readdirSync, readFileSync } from "node:fs"
import { join, relative, resolve, sep } from "node:path"
import ts from "typescript"
import type { Baseline } from "./baseline"

/** Grafo de imports del frontend (ADR-0180): `archivo → archivos que importa`, rutas relativas. */
export type ImportGraph = Record<string, string[]>

const SKIP_DIRS = new Set(["node_modules", "e2e", "stories", "scripts", "__tests__", "__mocks__", "public", "coverage", "storybook-static", "test-results", "playwright-report"])
const SOURCE = /\.tsx?$/
const NOT_APP = /\.(test|spec|stories)\.tsx?$|\.d\.ts$|config\.ts$/
const ROOT_BARREL = /^(features\/[^/]+|components\/(?:shared|entity-view))\/index\.tsx?$/
const GENERIC_LAYER = /^(components|hooks|contexts|lib|types)\//

const featureOf = (file: string): string | undefined => /^features\/([^/]+)\//.exec(file)?.[1]

function sourceFiles(dir: string, out: string[] = []): string[] {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
            if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith(".")) sourceFiles(join(dir, entry.name), out)
        } else if (SOURCE.test(entry.name) && !NOT_APP.test(entry.name)) out.push(join(dir, entry.name))
    }
    return out
}

function staticSpecifiers(js: string): string[] {
    const sf = ts.createSourceFile("x.js", js, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS)
    return sf.statements.flatMap((s) =>
        (ts.isImportDeclaration(s) || ts.isExportDeclaration(s)) && s.moduleSpecifier && ts.isStringLiteral(s.moduleSpecifier)
            ? [s.moduleSpecifier.text]
            : [])
}

/**
 * `runtime`: imports estáticos que sobreviven a la transpilación (sin tipos ni `import()`).
 * `direct`: lo mismo, pero un import con nombres desde un barrel apunta al archivo que declara cada
 * símbolo; lo que sigue en ciclo ahí no depende de los barrels.
 */
export function buildImportGraph(root: string): { runtime: ImportGraph; direct: ImportGraph } {
    const base = resolve(root)
    const files = sourceFiles(base)
    const known = new Set(files)
    const rel = (file: string) => relative(base, file).split(sep).join("/")
    const options: ts.CompilerOptions = {
        baseUrl: base, paths: { "@/*": ["./*"] }, moduleResolution: ts.ModuleResolutionKind.Bundler,
        module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext, jsx: ts.JsxEmit.ReactJSX,
        isolatedModules: true, noEmit: true, skipLibCheck: true, noLib: true, types: [],
    }
    const resolveLocal = (specifier: string, from: string): string | undefined => {
        const found = ts.resolveModuleName(specifier, from, options, ts.sys).resolvedModule
        const target = found && resolve(found.resolvedFileName)
        return target && known.has(target) && target !== from ? rel(target) : undefined
    }

    const runtime: ImportGraph = {}
    for (const file of files) {
        const js = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { ...options, noEmit: false }, fileName: file }).outputText
        runtime[rel(file)] = [...new Set(staticSpecifiers(js).flatMap((s) => resolveLocal(s, file) ?? []))]
    }

    const program = ts.createProgram(files, options)
    const checker = program.getTypeChecker()
    const direct: ImportGraph = {}
    for (const file of files) {
        const from = rel(file)
        const targets = new Set(runtime[from])
        for (const statement of program.getSourceFile(file)?.statements ?? []) {
            if (!ts.isImportDeclaration(statement)) continue
            const bindings = statement.importClause?.namedBindings
            if (!bindings || !ts.isNamedImports(bindings)) continue
            const barrel = checker.getSymbolAtLocation(statement.moduleSpecifier)?.valueDeclaration?.getSourceFile().fileName
            if (!barrel || !ROOT_BARREL.test(rel(barrel)) || !targets.has(rel(barrel))) continue
            targets.delete(rel(barrel))
            for (const element of bindings.elements) {
                let symbol = checker.getSymbolAtLocation(element.name)
                if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol)
                if (!symbol || !(symbol.flags & ts.SymbolFlags.Value)) continue
                const declaring = symbol.declarations?.[0]?.getSourceFile().fileName
                if (declaring && known.has(resolve(declaring)) && rel(declaring) !== from) targets.add(rel(declaring))
            }
        }
        direct[from] = [...targets]
    }
    return { runtime, direct }
}

/** Componentes fuertemente conexas con más de un archivo (Tarjan), de mayor a menor. */
export function stronglyConnected(graph: ImportGraph): string[][] {
    const index = new Map<string, number>()
    const stack: string[] = []
    const onStack = new Set<string>()
    const out: string[][] = []
    /** Devuelve el índice más antiguo alcanzable desde `node` por la pila. */
    function visit(node: string): number {
        const at = index.size
        index.set(node, at)
        stack.push(node)
        onStack.add(node)
        let low = at
        for (const next of graph[node] ?? []) {
            const seen = index.get(next)
            if (seen === undefined) low = Math.min(low, visit(next))
            else if (onStack.has(next)) low = Math.min(low, seen)
        }
        if (low !== at) return low
        const component = stack.splice(stack.indexOf(node))
        component.forEach((file) => onStack.delete(file))
        if (component.length > 1) out.push(component)
        return low
    }
    for (const node of Object.keys(graph)) if (!index.has(node)) visit(node)
    return out.sort((a, b) => b.length - a.length)
}

export interface ClassifiedEdges {
    /** Capa genérica → feature. */
    upward: Baseline
    /** Archivo → barrel que lo contiene. */
    ownBarrel: Baseline
    /** Feature → otra feature situada antes en el orden declarado. */
    backFeature: Baseline
    /** Features con dependencias que no tienen lugar en el orden. */
    unordered: string[]
}

export function classifyEdges(graph: ImportGraph, featureOrder: readonly string[]): ClassifiedEdges {
    const upward: Baseline = {}
    const ownBarrel: Baseline = {}
    const backFeature: Baseline = {}
    const unordered = new Set<string>()
    const add = (list: Baseline, from: string, to: string) => (list[from] ??= []).push(to)
    for (const [from, targets] of Object.entries(graph)) {
        for (const to of targets) {
            const barrelDir = ROOT_BARREL.exec(to)?.[1]
            if (barrelDir && from.startsWith(`${barrelDir}/`)) add(ownBarrel, from, to)
            const source = featureOf(from)
            const target = featureOf(to)
            if (GENERIC_LAYER.test(from) && target) add(upward, from, to)
            if (!source || !target || source === target) continue
            const [a, b] = [featureOrder.indexOf(source), featureOrder.indexOf(target)]
            if (a < 0) unordered.add(source)
            if (b < 0) unordered.add(target)
            if (a >= 0 && b >= 0 && a > b) add(backFeature, from, to)
        }
    }
    return { upward, ownBarrel, backFeature, unordered: [...unordered].sort() }
}
