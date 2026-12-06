import { createElement, type ReactNode } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useAccountSearch, useSingleAccount } from "@/hooks/useAccountSearch"
import { useContactSearch, useSingleContact } from "@/hooks/useContactSearch"
import { useProductSearch, useSingleProduct } from "@/hooks/useProductSearch"
import { useCategoryList } from "@/hooks/useCategoryList"
import { useWarehouseList } from "@/hooks/useWarehouseList"
import { useSaleOrderSearch } from "@/hooks/useSaleOrderSearch"
import { useWorkOrderSearch } from "@/hooks/useWorkOrderSearch"
import { useGroupSearch, useSingleGroup } from "@/hooks/useGroupSearch"
import { useSingleUser, useUserSearch } from "@/hooks/useUserSearch"

/** The requests behind the selectors (#496): what each lookup hook asks the server for. */

const get = vi.hoisted(() => vi.fn())
vi.mock("@/lib/api", () => ({ default: { get } }))

const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }, children)

const urls = () => get.mock.calls.map((call) => call[0] as string)
const run = <T,>(hook: () => T) => renderHook(hook, { wrapper })

beforeEach(() => {
    get.mockReset()
    get.mockResolvedValue({ data: { results: [{ id: 1 }], count: 1, next: null, previous: null } })
})

describe("react-query lookups", () => {
    it("accounts", async () => {
        const list = run(() => useAccountSearch("caja", true))
        await waitFor(() => expect(list.result.current.accounts).toEqual([{ id: 1 }]))
        run(() => useSingleAccount(7))
        await waitFor(() => expect(urls()).toContain("/accounting/accounts/7/"))
        expect(urls()).toContain("/accounting/accounts/?search=caja&is_leaf=true&limit=50")
    })

    it("contacts", async () => {
        const list = run(() => useContactSearch({ search: "ana", isCustomer: true }))
        await waitFor(() => expect(list.result.current.contacts).toEqual([{ id: 1 }]))
        run(() => useSingleContact(7))
        await waitFor(() => expect(urls()).toContain("/contacts/7/"))
        expect(urls()).toContain("/contacts/?search=ana&is_customer=true")
    })

    it("products", async () => {
        const list = run(() => useProductSearch({ search: "tinta", canBeSold: true, limit: 5 }))
        await waitFor(() => expect(list.result.current.products).toEqual([{ id: 1 }]))
        run(() => useSingleProduct(7))
        await waitFor(() => expect(urls()).toContain("/inventory/products/7/"))
        expect(urls()).toContain("/inventory/products/?search=tinta&parent_template__isnull=true&can_be_sold=true&page_size=5")
    })

    it("categories", async () => {
        get.mockResolvedValue({ data: [{ id: 1 }] })
        const list = run(() => useCategoryList())
        await waitFor(() => expect(list.result.current.categories).toEqual([{ id: 1 }]))
        expect(urls()).toEqual(["/inventory/categories/"])
    })

    it("warehouses", async () => {
        get.mockResolvedValue({ data: [{ id: 1 }] })
        const list = run(() => useWarehouseList())
        await waitFor(() => expect(list.result.current.warehouses).toEqual([{ id: 1 }]))
        expect(urls()).toEqual(["/inventory/warehouses/"])
    })

    it("groups", async () => {
        const list = run(() => useGroupSearch("ven", true, "TEAM"))
        await waitFor(() => expect(list.result.current.groups).toEqual([{ id: 1 }]))
        expect(get).toHaveBeenCalledWith("/core/groups/", { params: { limit: 50, search: "ven", kind: "TEAM" } })
        run(() => useSingleGroup(7))
        await waitFor(() => expect(urls()).toContain("/core/groups/7/"))
    })

    it("users", async () => {
        const list = run(() => useUserSearch("ana"))
        await waitFor(() => expect(list.result.current.users).toEqual([{ id: 1 }]))
        // Current behaviour: the filters travel nested under `params`.
        expect(get).toHaveBeenCalledWith("/core/users/", { params: { params: { search: "ana", limit: "50" } } })
        run(() => useSingleUser(7))
        await waitFor(() => expect(urls()).toContain("/core/users/7/"))
    })
})

describe("imperative lookups", () => {
    it("sale orders", async () => {
        const hook = run(() => useSaleOrderSearch())
        await act(() => hook.result.current.fetchOrders("77"))
        await act(() => hook.result.current.fetchSingleOrder(7))
        expect(get).toHaveBeenCalledWith("/sales/orders/", { params: { search: "77", page_size: "50" } })
        expect(urls()).toContain("/sales/orders/7/")
        expect(hook.result.current.orders).toEqual([{ id: 1 }])
    })

    it("work orders", async () => {
        const hook = run(() => useWorkOrderSearch())
        await act(() => hook.result.current.fetchOrders("88"))
        await act(() => hook.result.current.fetchSingleOrder(7))
        expect(urls()).toEqual(["/production/orders/?search=88&status_exclude=CANCELLED&limit=50", "/production/orders/7/"])
        expect(hook.result.current.orders).toEqual([{ id: 1 }])
    })
})
