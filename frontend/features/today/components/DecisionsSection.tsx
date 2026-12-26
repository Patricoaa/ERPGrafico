"use client"

import { Metric } from "@/components/shared"
import { usePendingTasksCount } from "@/features/workflow"

/** «Por decidir»: aprobaciones y tareas pendientes de la persona o de su grupo (la Bandeja). */
export function DecisionsSection() {
    const pending = usePendingTasksCount()
    return (
        <section aria-labelledby="today-decisions" className="space-y-3">
            <h2 id="today-decisions" className="text-base font-bold">Por decidir</h2>
            <Metric label="Pendientes en la Bandeja" value={pending} tone={pending > 0 ? "warning" : "neutral"} context="Aprobaciones y tareas tuyas o de tu grupo. Ábrelas en la Bandeja." />
        </section>
    )
}
