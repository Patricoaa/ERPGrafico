import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * Las pruebas e2e navegan a rutas escritas a mano. Si la ruta no existe la prueba "carga" una 404 y
 * no comprueba nada (auditoría UI/UX, P2-23: 11 rutas inexistentes). Este control las compara con
 * las pantallas reales de `app/`.
 */
const ROOT = join(__dirname, "..", "..")

function walk(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
        const full = join(dir, name)
        if (statSync(full).isDirectory()) walk(full, out)
        else out.push(full)
    }
    return out
}

/** `app/(dashboard)/sales/[id]/page.tsx` → regex de `/sales/<segmento>`. */
function routeRegexes(): RegExp[] {
    return walk(join(ROOT, "app"))
        .filter((f) => /[\\/]page\.tsx$/.test(f))
        .map((f) => relative(join(ROOT, "app"), f).replace(/[\\/]page\.tsx$/, ""))
        .map((r) => r.split(/[\\/]/).filter((seg) => !/^\(.*\)$/.test(seg)).join("/"))
        .map((r) => new RegExp("^/" + r.replace(/\[[^\]]+\]/g, "[^/]+") + "$"))
}

function e2eRoutes(): { file: string; path: string }[] {
    const found: { file: string; path: string }[] = []
    for (const file of readdirSync(join(ROOT, "e2e")).filter((f) => f.endsWith(".ts"))) {
        const src = readFileSync(join(ROOT, "e2e", file), "utf8")
        for (const m of src.matchAll(/goto\(\s*['"`](\/[^'"`?#]*)/g)) found.push({ file, path: m[1]! })
    }
    return found
}

describe("rutas de las pruebas e2e", () => {
    const regexes = routeRegexes()
    const routes = e2eRoutes()

    it("encuentra rutas para comprobar", () => {
        expect(routes.length).toBeGreaterThan(5)
    })

    it.each(routes.filter((r) => r.path !== "/").map((r) => [r.file, r.path]))("%s navega a una pantalla que existe: %s", (_file, path) => {
        const exists = regexes.some((re) => re.test(path!.replace(/\/$/, "") || "/"))
        expect(exists, `${path} no tiene page.tsx en app/`).toBe(true)
    })
})
