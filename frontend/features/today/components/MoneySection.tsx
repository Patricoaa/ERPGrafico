"use client"

import { Metric, MetricStrip } from "@/components/shared"
import { useOpenPosSessions, useOrdersToInvoice } from "../hooks/useToday"

interface MoneySectionProps {
    billing: boolean
    cash: boolean
}

/** «Por facturar» y «Caja»: lo que gerencia y administración revisan al empezar el día. */
export function MoneySection({ billing, cash }: MoneySectionProps) {
    const toInvoice = useOrdersToInvoice(billing)
    const sessions = useOpenPosSessions(cash)
    const retry = (refetch: () => unknown, message: string) => ({ message, onRetry: () => void refetch() })

    return (
        <section aria-labelledby="today-money" className="space-y-3">
            <h2 id="today-money" className="text-base font-bold">Por facturar y caja</h2>
            <MetricStrip label="Facturación y caja">
                {billing && (
                    <Metric label="Pedidos por facturar" value={toInvoice.data} context="Confirmados, sin factura emitida" href="/sales/docs" loading={toInvoice.isLoading} error={toInvoice.isError ? retry(toInvoice.refetch, "No se pudo contar los pedidos.") : undefined} />
                )}
                {cash && (
                    <Metric label="Cajas abiertas" value={sessions.data} context="Sesiones de POS sin cerrar" href="/sales/sessions" loading={sessions.isLoading} error={sessions.isError ? retry(sessions.refetch, "No se pudo contar las cajas.") : undefined} />
                )}
            </MetricStrip>
        </section>
    )
}
