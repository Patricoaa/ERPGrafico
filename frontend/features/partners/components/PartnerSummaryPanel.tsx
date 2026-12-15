"use client"

import { AlertTriangle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Banner, EmptyState, SkeletonShell } from "@/components/shared"
import { formatCurrency } from "@/lib/money"
import type { Partner, PartnerAlertCode } from "@/features/contacts"
import { usePartnerOverview } from "../hooks"
import { PartnerParticipationView } from "./PartnerParticipationView"

const money = (v: string | number | null | undefined) => formatCurrency(Number(v) || 0)

const ALERT_TITLE: Record<PartnerAlertCode, string> = {
    excess_capital: "Exceso de capital",
    pending_capital: "Capital pendiente",
    dividends_payable: "Dividendos por pagar",
    retained_earnings: "Utilidades retenidas",
}

const ALERT_HINT: Record<PartnerAlertCode, string> = {
    excess_capital: "Hay capital enterado por sobre lo suscrito.",
    pending_capital: "Hay capital suscrito que aún no se entera.",
    dividends_payable: "Hay dividendos acordados sin pagar.",
    retained_earnings: "Hay utilidades retenidas disponibles para distribuir.",
}

interface PartnerSummaryPanelProps {
    partner: Partner
    onGoToTab: (tab: "capital") => void
}

/** Pestaña Resumen: alertas que llevan a Capital y la participación del socio (la misma vista de su perfil). */
export function PartnerSummaryPanel({ partner, onGoToTab }: PartnerSummaryPanelProps) {
    const { data: overview, isLoading, isError, refetch } = usePartnerOverview(partner.id)

    if (isError) {
        return (
            <EmptyState
                icon={AlertTriangle}
                context="generic"
                title="No pudimos cargar el resumen"
                description="Revisa tu conexión e intenta nuevamente."
                variant="compact"
                action={<Button variant="outline" size="sm" onClick={() => void refetch()}>Reintentar</Button>}
            />
        )
    }

    return (
        <SkeletonShell isLoading={isLoading || !overview} ariaLabel="Cargando resumen del socio">
            {overview && (
                <div className="space-y-8">
                    {overview.alerts.length > 0 && (
                        <section aria-label="Alertas" className="space-y-2">
                            {overview.alerts.map(alert => (
                                <Banner
                                    key={alert.code}
                                    tone={alert.severity === "warning" ? "warning" : "info"}
                                    bleed="lg"
                                    title={ALERT_TITLE[alert.code]}
                                    value={money(alert.amount)}
                                    actions={
                                        <Button type="button" size="sm" variant="ghost" className="shrink-0" onClick={() => onGoToTab(alert.target_tab)}>
                                            Ver en Capital
                                        </Button>
                                    }
                                >
                                    {ALERT_HINT[alert.code]}
                                </Banner>
                            ))}
                        </section>
                    )}

                    <PartnerParticipationView partnerId={partner.id} />
                </div>
            )}
        </SkeletonShell>
    )
}
