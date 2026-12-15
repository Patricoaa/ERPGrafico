"use client"

import { ArrowRightLeft } from "lucide-react"
import { Section } from "@/components/shared"
import type { Partner } from "@/features/contacts"
import { PartnerMovementsTable } from "./PartnerMovementsTable"

/** Pestaña Movimientos de capital de la ficha del socio. */
export function PartnerCapitalMovementsPanel({ partner }: { partner: Partner }) {
    return (
        <section aria-label="Movimientos de capital" className="space-y-4">
            <Section.Header spaced title="Movimientos de capital" icon={ArrowRightLeft} />
            <PartnerMovementsTable partnerId={partner.id} />
        </section>
    )
}
