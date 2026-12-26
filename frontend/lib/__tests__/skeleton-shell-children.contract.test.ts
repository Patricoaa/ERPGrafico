/**
 * ADR-0247: `SkeletonShell` draws the shape of its children. A child that waits for the data
 * (`{data && <Panel />}`) leaves it without a shape, so it falls back to a generic block.
 * Give the child placeholder data or, when the shape depends on the record, use `RouteLoading`.
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")

function sources(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const full = path.join(dir, name)
        if (statSync(full).isDirectory()) return name === "__tests__" || name === "node_modules" ? [] : sources(full)
        return /\.tsx$/.test(name) && !/\.(test|stories)\.tsx$/.test(name) ? [full] : []
    })
}

/** First child is `{x && (` or `{x && <`. Conditions about the error state are banners, not the content. */
const GATED = /<SkeletonShell\b(?:[^>{]|\{[^{}]*\})*>\s*\{\s*(?!isError\b)[\w.?!&| ]+&&\s*[(<]/

function gatedShells(source: string): boolean {
    return GATED.test(source)
}

describe("SkeletonShell children (ADR-0247)", () => {
    it("detects content that waits for the data", () => {
        expect(gatedShells("<SkeletonShell isLoading={isLoading || !data}>\n  {data && (\n <Panel />)}")).toBe(true)
        expect(gatedShells("<SkeletonShell isLoading={l}>\n  {order && !l && <Panel />}")).toBe(true)
        expect(gatedShells("<SkeletonShell isLoading={l}>\n  <Panel data={data ?? PLACEHOLDER} />")).toBe(false)
    })

    it("no component gates its content on the data it is waiting for", () => {
        const files = ["app", "components", "features"].flatMap((dir) => sources(path.join(frontend, dir)))
        const offenders = files.filter((file) => gatedShells(readFileSync(file, "utf8"))).map((file) => path.relative(frontend, file))
        expect(offenders).toEqual([])
    })
})
