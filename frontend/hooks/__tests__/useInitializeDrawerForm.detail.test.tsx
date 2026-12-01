import { renderHook } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { useForm } from "react-hook-form"
import { useInitializeDrawerForm } from "../useInitializeDrawerForm"

vi.mock("../useDirtyGuard", () => ({ useDirtyGuard: () => undefined }))

type Values = { name: string; address: string }
type Data = { id: number; name: string; address?: string }
const EMPTY: Values = { name: "", address: "" }
const map = (d: Data): Values => ({ name: d.name, address: d.address ?? "" })

function setup(initial: { data: Data; pending?: boolean }) {
    return renderHook(
        ({ data, pending }: { data: Data; pending?: boolean }) => {
            const form = useForm<Values>({ defaultValues: EMPTY })
            useInitializeDrawerForm({ form, open: true, initialData: data, mapData: map, defaultValues: EMPTY, recordPending: pending })
            return form
        },
        { initialProps: initial },
    )
}

describe("useInitializeDrawerForm — detalle que llega después de la fila (ADR-0170)", () => {
    it("re-inicializa con el detalle cuando deja de estar pendiente", () => {
        const { result, rerender } = setup({ data: { id: 1, name: "Central" }, pending: true })
        expect(result.current.getValues()).toEqual({ name: "Central", address: "" })
        rerender({ data: { id: 1, name: "Central", address: "Av. Industrial 1234" }, pending: false })
        expect(result.current.getValues()).toEqual({ name: "Central", address: "Av. Industrial 1234" })
    })

    it("no pisa cambios del usuario", () => {
        const { result, rerender } = setup({ data: { id: 1, name: "Central" }, pending: true })
        result.current.setValue("name", "Central Norte", { shouldDirty: true })
        rerender({ data: { id: 1, name: "Central", address: "Av. Industrial 1234" }, pending: false })
        expect(result.current.getValues("name")).toBe("Central Norte")
    })

    it("sin recordPending, los cambios de datos con el mismo id no reinician (comportamiento previo)", () => {
        const { result, rerender } = setup({ data: { id: 1, name: "Central" } })
        rerender({ data: { id: 1, name: "Otro" } })
        expect(result.current.getValues("name")).toBe("Central")
    })
})
