import { act, render, renderHook, screen } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { useWarehouseRecordActions } from "../useWarehouseRecordActions"

vi.mock("@/components/providers", () => ({ useGlobalModals: () => ({ openEntity: vi.fn() }) }))
vi.mock("../useWarehouseMutations", () => ({ useWarehouseMutations: () => ({ archiveWarehouse: vi.fn(async () => ({})) }) }))

describe("useWarehouseRecordActions (ADR-0171)", () => {
    it("la fila y el drawer usan la misma confirmación", () => {
        const { result } = renderHook(() => useWarehouseRecordActions())
        act(() => result.current.ctx.onArchive({ id: 5, name: "Central", is_active: true }))
        render(<>{result.current.dialogs}</>)
        expect(screen.getAllByText("Archivar bodega")).toHaveLength(1)
    })
})
