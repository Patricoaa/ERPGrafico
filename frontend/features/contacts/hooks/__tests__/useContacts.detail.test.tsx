import { renderHook, act } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import React from "react"
import { useContactMutations } from "../useContacts"

vi.mock("../../api/contactsApi", () => ({ contactsApi: {
    updateContact: vi.fn(async (id: number) => ({ id })),
    archiveContact: vi.fn(async (id: number) => ({ id })),
} }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }) }))

describe("contactos — detalle del drawer (ADR-0170)", () => {
    it.each(["update", "archive"] as const)("%s invalida el detalle por id", async (kind) => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
        client.setQueryData(["/contacts", "7"], { id: 7, name: "Ana", is_active: true })
        const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
        const { result } = renderHook(() => useContactMutations(), { wrapper })
        await act(async () => {
            if (kind === "update") await result.current.updateContact({ id: 7, payload: { name: "Ana M." } })
            else await result.current.archiveContact({ id: 7, is_active: false })
        })
        expect(client.getQueryState(["/contacts", "7"])?.isInvalidated).toBe(true)
    })

    it.each(["update", "archive"] as const)("%s no invalida el detalle de otro contacto abierto", async (kind) => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
        client.setQueryData(["/contacts", "7"], { id: 7, name: "Ana" })
        client.setQueryData(["/contacts", "8"], { id: 8, name: "Beto" })
        const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
        const { result } = renderHook(() => useContactMutations(), { wrapper })
        await act(async () => {
            if (kind === "update") await result.current.updateContact({ id: 7, payload: { name: "Ana M." } })
            else await result.current.archiveContact({ id: 7, is_active: false })
        })
        expect(client.getQueryState(["/contacts", "8"])?.isInvalidated).toBe(false)
    })
})
