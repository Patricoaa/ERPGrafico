import { describe, expect, it, vi } from "vitest"
import { applyApiFieldErrors } from "@/lib/errors"

function apiError(details: Record<string, unknown>) {
    return {
        response: {
            status: 400,
            data: { error: { message: "Datos inválidos", code: "validation_error", details } },
        },
    }
}

describe("applyApiFieldErrors", () => {
    it("aplica rutas anidadas", () => {
        const setError = vi.fn()
        const applied = applyApiFieldErrors(
            apiError({ "pricing.adjustments.2.min_quantity": ["Se solapa", "con otro"] }),
            setError,
        )
        expect(applied).toEqual(["pricing.adjustments.2.min_quantity"])
        expect(setError).toHaveBeenCalledWith("pricing.adjustments.2.min_quantity", {
            type: "server",
            message: "Se solapa con otro",
        })
    })

    it("quita el prefijo", () => {
        const setError = vi.fn()
        const applied = applyApiFieldErrors(
            apiError({ "variant_updates.0.pricing.base.gross": ["Obligatorio"], "variant_updates.1.pricing.base": ["x"] }),
            setError,
            { prefix: "variant_updates.0." },
        )
        expect(applied).toEqual(["pricing.base.gross"])
        expect(setError).toHaveBeenCalledTimes(1)
    })

    it("ignora claves desconocidas", () => {
        const setError = vi.fn()
        const applied = applyApiFieldErrors(
            apiError({ "pricing.base": ["Falta base"], sku_externo: ["?"] }),
            setError,
            { known: (path) => path.startsWith("pricing") },
        )
        expect(applied).toEqual(["pricing.base"])
        expect(setError).toHaveBeenCalledTimes(1)
    })

    it("sin envelope devuelve []", () => {
        const setError = vi.fn()
        expect(applyApiFieldErrors(new Error("red"), setError)).toEqual([])
        expect(applyApiFieldErrors({ response: { status: 500, data: "boom" } }, setError)).toEqual([])
        expect(setError).not.toHaveBeenCalled()
    })
})
