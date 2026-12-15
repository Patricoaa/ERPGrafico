"use client"

import { Section } from "@/components/shared"
import { PartnerDistributionsPanel, PartnerMovementsTable, PartnerParticipationView } from "@/features/partners"

export type PartnerProfileSection = "partner" | "partner-movements" | "partner-distributions"

/** Secciones de «Sociedad» del perfil: las mismas vistas de la ficha del socio, sobre el propio contacto. */
export function PartnerProfileTab({ contactId, section }: { contactId: number; section: PartnerProfileSection }) {
    return (
        <div className="h-full min-w-0 overflow-y-auto custom-scrollbar">
            {section === "partner" && <PartnerParticipationView partnerId={contactId} />}
            {section === "partner-movements" && (
                <section aria-label="Movimientos de capital">
                    <Section.Header as="h2" title="Movimientos de capital" className="mb-3" />
                    <PartnerMovementsTable partnerId={contactId} />
                </section>
            )}
            {section === "partner-distributions" && (
                <section aria-label="Distribución de utilidades">
                    <Section.Header as="h2" title="Distribución de utilidades" className="mb-3" />
                    <PartnerDistributionsPanel partnerId={contactId} />
                </section>
            )}
        </div>
    )
}
