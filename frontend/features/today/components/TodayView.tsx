"use client"

import { PageHeader } from "@/components/shared"
import { useAuth } from "@/contexts/AuthContext"
import { todayBlocks } from "@/lib/today-blocks"
import { DecisionsSection } from "./DecisionsSection"
import { MoneySection } from "./MoneySection"
import { WorkSection } from "./WorkSection"

/**
 * «Hoy» (ADR-0246): lo que la persona debe mirar al empezar, según sus permisos. Cada bloque pide sus
 * propios datos y falla solo: un contador caído no apaga el resto.
 */
export function TodayView() {
    const { can } = useAuth()
    const blocks = todayBlocks(can)
    const billing = blocks.includes("billing")
    const cash = blocks.includes("cash")

    return (
        <div className="flex flex-col gap-6">
            <PageHeader title="Hoy" description="Lo que necesita tu atención al empezar." iconName="calendar-check" variant="minimal" />
            {blocks.includes("work") && <WorkSection />}
            {blocks.includes("decisions") && <DecisionsSection />}
            {(billing || cash) && <MoneySection billing={billing} cash={cash} />}
        </div>
    )
}
