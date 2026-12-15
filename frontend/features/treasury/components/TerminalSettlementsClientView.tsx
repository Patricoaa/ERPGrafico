"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { TabBar, TabBarContent } from "@/components/shared"
import { useTerminalSettlementAdjustments } from "../hooks/useTerminalSettlements"
import { TerminalSettlementAdjustmentsView } from "./TerminalSettlementAdjustmentsView"
import { TerminalSettlementsView } from "./TerminalSettlementsView"

type SettlementsTab = "abonos" | "ajustes"

const isTab = (v: string | null): v is SettlementsTab => v === "abonos" || v === "ajustes"

/**
 * Abonos del terminal (ADR-0224): los abonos y su mesa de ajustes en una sola vista, porque un ajuste
 * siempre cuelga de un abono confirmado. La pestaña vive en `?vista=` (los filtros de cada una se
 * limpian al cambiar, para no arrastrar los de la otra).
 */
export function TerminalSettlementsClientView() {
    const router = useRouter()
    const pathname = usePathname()
    const vista = useSearchParams().get("vista")
    const active: SettlementsTab = isTab(vista) ? vista : "abonos"

    // Solo el conteo: una página de una fila basta.
    const { page } = useTerminalSettlementAdjustments({ status: "OPEN", page: 1, page_size: 1 })
    const openCount = page?.count

    return (
        <TabBar
            items={[
                { value: "abonos", label: "Abonos" },
                { value: "ajustes", label: "Ajustes", badge: openCount || undefined },
            ]}
            value={active}
            onValueChange={(next) => router.replace(next === "abonos" ? pathname : `${pathname}?vista=${next}`)}
            variant="underline"
            dense
            className="flex-1 min-h-0 flex flex-col"
            contentClassName="flex-1 min-h-0 flex flex-col"
        >
            <TabBarContent value="abonos" className="mt-0 outline-none flex-1 min-h-0 flex flex-col">
                <TerminalSettlementsView />
            </TabBarContent>
            <TabBarContent value="ajustes" className="mt-0 outline-none flex-1 min-h-0 flex flex-col">
                <TerminalSettlementAdjustmentsView />
            </TabBarContent>
        </TabBar>
    )
}

export default TerminalSettlementsClientView
