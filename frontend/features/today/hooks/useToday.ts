"use client"

import { useQuery } from "@tanstack/react-query"
import { staleTime } from "@/lib/query-config"
import { countRecords, getWorkToday } from "../api/todayApi"

/** Cada bloque de «Hoy» pide sus datos solo si la persona lo ve (`enabled`, ADR-0246). */
export const TODAY_KEYS = {
    work: ["today", "work"] as const,
    toInvoice: ["today", "to-invoice"] as const,
    openSessions: ["today", "open-sessions"] as const,
}

export function useWorkToday(enabled: boolean) {
    return useQuery({ queryKey: TODAY_KEYS.work, queryFn: getWorkToday, enabled, staleTime: staleTime.volatile })
}

/** Confirmed sale orders without a posted, numbered invoice. */
export function useOrdersToInvoice(enabled: boolean) {
    return useQuery({
        queryKey: TODAY_KEYS.toInvoice,
        queryFn: () => countRecords("/sales/orders/", { status: "CONFIRMED", billing_status: "PENDING" }),
        enabled,
        staleTime: staleTime.standard,
    })
}

export function useOpenPosSessions(enabled: boolean) {
    return useQuery({
        queryKey: TODAY_KEYS.openSessions,
        queryFn: () => countRecords("/treasury/pos-sessions/", { status: "OPEN" }),
        enabled,
        staleTime: staleTime.standard,
    })
}
