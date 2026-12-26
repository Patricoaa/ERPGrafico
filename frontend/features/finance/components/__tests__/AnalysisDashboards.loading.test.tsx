import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const query = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
vi.mock("../../hooks/useAnalysis", () => ({ useAnalysis: (params?: unknown) => (params ? query.current : {}) }))
vi.mock("../../hooks/useBIAnalytics", () => ({ useBIAnalytics: (params?: unknown) => (params ? query.current : {}) }))

import { BIAnalyticsDashboard } from "../BIAnalyticsDashboard"
import { RatiosDashboard } from "../RatiosDashboard"

/** ADR-0247: una sola silueta (los gráficos ya montados) y un error que no se disfraza de «sin datos». */
describe.each([
    ["ratios", RatiosDashboard, 4],
    ["BI", BIAnalyticsDashboard, 3],
] as const)("carga del panel de %s", (_name, Dashboard, charts) => {
    beforeEach(() => { query.current = {} })

    it("monta sus gráficos mientras carga", () => {
        query.current = { isLoading: true, isError: false }
        const { container } = render(<Dashboard />)
        const shell = container.querySelector("[data-skeleton-shell]")
        expect(shell?.querySelectorAll('div[role="img"]')).toHaveLength(charts)
    })

    it("muestra el error con reintento si la primera carga falla", () => {
        const refetch = vi.fn()
        query.current = { isLoading: false, isError: true, error: { response: { status: 500 } }, refetch }
        render(<Dashboard />)
        expect(screen.getByText("No pudimos cargar el análisis")).toBeInTheDocument()
        expect(screen.queryByText(/No hay datos disponibles/)).not.toBeInTheDocument()
        fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
        expect(refetch).toHaveBeenCalledTimes(1)
    })
})
