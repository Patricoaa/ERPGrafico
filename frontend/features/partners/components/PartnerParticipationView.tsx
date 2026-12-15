"use client"

import { Button } from "@/components/ui/button"
import { EmptyState, Section, SkeletonShell, StaleDataBanner } from "@/components/shared"
import { formatCurrency } from "@/lib/money"
import { formatPlainDate } from "@/lib/utils"
import { usePartnerStatement } from "../hooks"
import { PartnerParticipationPanel } from "./PartnerParticipationPanel"
import { PartnerParticipationHistory } from "./PartnerParticipationHistory"

/**
 * Participación de un socio: distribución del capital junto a sus cifras y, debajo, la evolución histórica.
 * La comparten el perfil del usuario socio y el Resumen de la ficha del socio.
 */
export function PartnerParticipationView({ partnerId }: { partnerId: number }) {
    const { data: statement, isLoading, isError, refetch } = usePartnerStatement(partnerId)

    if (!statement) {
        if (isLoading) return <SkeletonShell isLoading ariaLabel="Cargando participación del socio" />
        return (
            <EmptyState
                context="finance"
                variant="compact"
                title={isError ? "No se pudo cargar la información societaria" : "Sin información societaria"}
                description={isError ? "Comprueba la conexión e inténtalo nuevamente." : "No hay datos de participación disponibles."}
                action={isError ? <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>Reintentar</Button> : undefined}
            />
        )
    }

    const { contact, summary } = statement
    const since = contact.partner_since || contact.created_at

    return (
        <div className="@container space-y-8">
            {isError && <StaleDataBanner />}
            <div className="grid grid-cols-1 items-start gap-6 @[40rem]:grid-cols-[minmax(0,1.4fr)_minmax(15rem,0.8fr)] @[40rem]:gap-10">
                <section aria-label="Distribución de capital" className="min-w-0">
                    <Section.Header as="h2" title="Distribución de capital" className="mb-2" />
                    <PartnerParticipationPanel partnerId={partnerId} />
                </section>
                <Section as="h2" title="Resumen" className="min-w-0">
                    <Section.Row variant="stat" plain title="Socio" value={since ? `Desde ${formatPlainDate(since)}` : "Desde —"} />
                    <Section.Row variant="stat" title="Capital suscrito" value={formatCurrency(summary.total_contributions)} />
                    <Section.Row variant="stat" title="Capital pagado" value={formatCurrency(summary.total_paid_in)} />
                    <Section.Row variant="stat" title="Retiro provisorio" value={formatCurrency(summary.provisional_withdrawals)} />
                    <Section.Row variant="stat" title="Utilidades retenidas" value={formatCurrency(summary.earnings_balance)} />
                </Section>
            </div>
            <section aria-label="Evolución de la participación" className="min-w-0">
                <Section.Header as="h2" title="Evolución de la participación" className="mb-3" />
                <PartnerParticipationHistory partnerId={partnerId} />
            </section>
        </div>
    )
}
