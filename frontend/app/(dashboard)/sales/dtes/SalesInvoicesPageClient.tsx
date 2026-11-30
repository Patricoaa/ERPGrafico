"use client"

import { SalesInvoicesClientView } from "@/features/billing"

/** La fila abre la ficha documental de la factura en su pestaña; el enlace es ?open=billing.invoice:id (ADR-0168). */
export default function SalesInvoicesPageClient() {
    return <SalesInvoicesClientView />
}
