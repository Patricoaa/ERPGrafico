import { beforeEach, describe, expect, it, vi } from "vitest"

const get = vi.hoisted(() => vi.fn<(url: string, config: { params: URLSearchParams }) => Promise<unknown>>())
vi.mock("@/lib/api", () => ({ default: { get } }))
vi.mock("@/hooks/useContact", () => ({ fetchContact: vi.fn(), fetchContactCreditLedger: vi.fn() }))

import { contactsApi } from "../contactsApi"

describe("contactsApi.getContactsPage", () => {
    beforeEach(() => get.mockReset())

    it("pide la página indicada y conserva el total del servidor", async () => {
        get.mockResolvedValue({ data: { count: 50030, next: "x", previous: null, results: [{ id: 1 }] } })
        const page = await contactsApi.getContactsPage({ search: "ana", is_active: "false" }, { pageIndex: 2, pageSize: 50 })
        const params = get.mock.calls[0]![1].params
        expect(params.get("page")).toBe("3")
        expect(params.get("page_size")).toBe("50")
        expect(params.get("search")).toBe("ana")
        expect(params.get("is_active")).toBe("false")
        expect(page).toMatchObject({ count: 50030, pageIndex: 2, hasNextPage: true, hasPrevPage: false })
        expect(page.results).toHaveLength(1)
    })

    it("falla si el servidor no devuelve el sobre paginado", async () => {
        get.mockResolvedValue({ data: [{ id: 1 }] })
        await expect(contactsApi.getContactsPage(undefined, { pageIndex: 0, pageSize: 50 })).rejects.toThrow(/envelope/)
    })
})
