"use client"

import { useMemo, useState } from "react"
import { PieChart, TrendingUp, Landmark, ArrowRightLeft } from "lucide-react"
import { Section, toDrawerItems, type StructuredAction } from "@/components/shared"
import { EntityDrawer, relationsTab, changePermissionOf } from "@/features/_shared"
import { useAuth } from "@/contexts/AuthContext"
import { DocumentRelationsTab } from "@/features/documents"
import { usePartners } from "@/features/contacts"
import { formatPlainDate } from "@/lib/utils"
import { usePartnerOverview } from "../hooks"
import { partnerMenuActions } from "./partnerActions"
import { usePartnerActions } from "./PartnerActionModal"
import { PartnerDistributionsPanel } from "./PartnerDistributionsPanel"
import { PartnerSummaryPanel } from "./PartnerSummaryPanel"
import { PartnerCapitalPanel } from "./PartnerCapitalPanel"
import { PartnerCapitalMovementsPanel } from "./PartnerCapitalMovementsPanel"

interface PartnerDrawerProps {
    /** Id del contacto-socio. */
    id: number | null
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess?: () => void
}

/**
 * Ficha del socio (`contacts.partner`, ADR-0132/0133) — arquetipo maestro de lectura (ADR-0170): resumen, capital
 * (composición), movimientos de capital, distribuciones y relaciones. Sin `form`: no se edita aquí, sus acciones
 * (suscribir, aportar, transferir, retirar, dar de baja) salen de `partnerActionsFor`, la misma fuente que la fila.
 */
export function PartnerDrawer({ id, open, onOpenChange, onSuccess }: PartnerDrawerProps) {
    const { partners, isLoading } = usePartners()
    const partner = useMemo(() => partners.find(p => p.id === id), [partners, id])
    const [activeTab, setActiveTab] = useState("summary")
    const { run, host } = usePartnerActions({
        onDemoted: () => { onSuccess?.(); onOpenChange(false) },
    })

    // Misma query que los paneles (mismo key): sin petición extra.
    const { data: overview } = usePartnerOverview(partner ? id : null)
    const taxId = overview?.info.tax_id || partner?.tax_id
    const since = overview?.info.partner_since
    const subtitle = taxId
        ? (since ? `RUT ${taxId} · socio desde ${formatPlainDate(since)}` : `RUT ${taxId}`)
        : undefined

    // Todas las acciones del socio en el ⋮ (la navegación de la fila no aplica aquí: `surface: "both"`);
    // la baja bloqueada sigue visible, deshabilitada y con su motivo.
    // Sin permiso de edición del socio, las acciones siguen visibles pero deshabilitadas, con el motivo (como `useRecordActions`).
    const { can } = useAuth()
    const canChange = can(changePermissionOf("contacts.partner"))
    const menu: StructuredAction[] = partner
        ? partnerMenuActions(partner, { run }).map((a) => {
            if (!('action' in a)) return a
            const both = { ...a, surface: "both" as const }
            return canChange || both.disabled ? both : { ...both, disabled: true, disabledReason: "No tienes permiso para editar socio" }
        })
        : []

    return (
        <>
        <EntityDrawer
            archetype="master"
            label="contacts.partner"
            // Sin socio: el marco lo trata como registro existente (no «Nuevo»); el cuerpo explica por qué no hay ficha.
            record={partner ?? (id ? { id } : null)}
            open={open}
            onOpenChange={onOpenChange}
            isLoading={isLoading && !partner}
            actions={toDrawerItems(menu)}
            auditType="contact"
            identityOptions={subtitle ? { overrideSubtitle: subtitle } : undefined}
        >
            {partner && id ? (
                <EntityDrawer.Tabs
                    activeTab={activeTab}
                    onTabChange={setActiveTab}
                    tabs={[
                        { value: "summary", label: "Resumen", icon: TrendingUp, content: <PartnerSummaryPanel partner={partner} onGoToTab={setActiveTab} /> },
                        { value: "capital", label: "Capital", icon: Landmark, content: <PartnerCapitalPanel partner={partner} run={run} /> },
                        { value: "movements", label: "Movimientos de capital", icon: ArrowRightLeft, content: <PartnerCapitalMovementsPanel partner={partner} /> },
                        {
                            value: "distributions",
                            label: "Distribución de utilidades",
                            icon: PieChart,
                            content: (
                                <section aria-label="Distribución de utilidades" className="space-y-4">
                                    <Section.Header spaced title="Distribución de utilidades" icon={PieChart} />
                                    <PartnerDistributionsPanel partnerId={id} />
                                </section>
                            ),
                        },
                        {
                            ...relationsTab("contacts.partner", id),
                            content: <DocumentRelationsTab label="contacts.partner" id={id} sectionActions={{}} rowActions={() => []} />,
                        },
                    ]}
                />
            ) : (
                <p className="text-sm text-muted-foreground">Este contacto no es un socio de la sociedad.</p>
            )}
        </EntityDrawer>
        {host}
        </>
    )
}
