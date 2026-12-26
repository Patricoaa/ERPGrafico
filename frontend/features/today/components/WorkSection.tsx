"use client"

import { Metric, MetricStrip } from "@/components/shared"
import { translateProductionStage } from "@/lib/utils"
import { useWorkToday } from "../hooks/useToday"

const LIST = "/production/orders?view=list"

/** «Mi trabajo»: lo atrasado, lo que vence hoy, lo asignado a mí y la cola por etapa. */
export function WorkSection() {
    const { data, isLoading, isError, refetch } = useWorkToday(true)
    const error = isError ? { message: "No se pudo cargar el trabajo de hoy.", onRetry: () => void refetch() } : undefined
    const stages = Object.entries(data?.by_stage ?? {}).sort(([, a], [, b]) => b - a)

    return (
        <section aria-labelledby="today-work" className="space-y-3">
            <h2 id="today-work" className="text-base font-bold">Mi trabajo</h2>
            <MetricStrip label="Órdenes de trabajo de hoy">
                <Metric label="Atrasadas" value={data?.overdue} tone={data && data.overdue > 0 ? "destructive" : "neutral"} context="En proceso, con fecha vencida" href={`${LIST}&v=overdue&overdue=true`} loading={isLoading} error={error} />
                <Metric label="Para hoy" value={data?.due_today} tone={data && data.due_today > 0 ? "warning" : "neutral"} context="Vencen hoy" href={`${LIST}&v=due_today&due_today=true`} loading={isLoading} error={error} />
                <Metric label="Asignadas a mí" value={data?.mine} context="Con una tarea pendiente mía o de mi grupo" href={`${LIST}&v=mine&my_tasks=true`} loading={isLoading} error={error} />
            </MetricStrip>
            {stages.length > 0 && (
                <ul aria-label="Cola por etapa" className="flex flex-wrap gap-2 text-sm">
                    {stages.map(([stage, count]) => (
                        <li key={stage} className="rounded-sm border px-2 py-1">
                            <span className="text-muted-foreground">{translateProductionStage(stage)}</span>{" "}
                            <span className="font-semibold tabular-nums">{count}</span>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    )
}
