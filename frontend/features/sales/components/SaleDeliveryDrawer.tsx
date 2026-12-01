"use client"

import { useEffect } from "react"
import { Package } from "lucide-react"
import { DataCell } from "@/components/shared"
import { Collection, useEntityCollection } from "@/components/entity-view"
import { DocumentRefLink, DocumentSheet, SHEET_LEFT } from "@/features/documents"
import { useGlobalModalActions } from "@/components/providers/GlobalModalProvider"
import { useSaleDelivery } from "../hooks/useSaleDeliveries"
import { saleDeliveryLineEntity, saleDeliveryLineViews, type SaleDeliveryLine } from "../entity-view/saleDeliveryLine.entity"
import { getDomainConceptTitle } from "@/lib/entity-registry"

interface SaleDeliveryDrawerProps {
    id?: number | null
    open: boolean
    onOpenChange: (open: boolean) => void
}

/**
 * Ficha documental del despacho (GAP-06, ADR-0083): contexto (cliente, fecha, bodega, OV)
 * + productos con su movimiento de stock + relaciones.
 */
export function SaleDeliveryDrawer({ id, open, onOpenChange }: SaleDeliveryDrawerProps) {
    const { data: delivery, isLoading, isError } = useSaleDelivery(open ? id ?? null : null)
    const { setEntityDisplay } = useGlobalModalActions()
    const lines = (delivery?.lines as SaleDeliveryLine[] | undefined) ?? []
    const collection = useEntityCollection(saleDeliveryLineEntity, { rows: lines }, { pagination: { mode: "none" } })

    useEffect(() => {
        if (delivery?.id && delivery.display_id) {
            setEntityDisplay('sales.saledelivery', Number(delivery.id), String(delivery.display_id))
        }
    }, [delivery?.id, delivery?.display_id, setEntityDisplay])

    return (
        <>

            <DocumentSheet
            label="sales.saledelivery"
            open={open}
            onOpenChange={onOpenChange}
            document={delivery ? { id: Number(delivery.id), display_id: delivery.display_id as string | undefined } : null}
            isLoading={isLoading}
            error={isError ? new Error("No se pudo cargar el despacho.") : undefined}
            loadingLabel="Cargando despacho"
            status={delivery ? String(delivery.status) : null}
            auditType="sale_delivery"
            printable
            context={delivery ? [
                { label: "Cliente", value: String(delivery.customer_name ?? "") },
                { label: "Fecha", value: delivery.delivery_date ? <DataCell.Date value={String(delivery.delivery_date)} size="xs" className={SHEET_LEFT} /> : null },
                { label: "Bodega", value: String(delivery.warehouse_name ?? "") },
                {
                    label: getDomainConceptTitle('ov'),
                    value: delivery.sale_order ? (
                        <DocumentRefLink documentRef={delivery.sale_order_document} />
                    ) : null,
                },
            ] : []}
            sections={[{
                title: "Productos",
                icon: Package,
                content: (
                    <Collection.Root collection={collection} label="Productos">
                        <Collection.View table={saleDeliveryLineViews.table} emptyTitle="No hay líneas" emptyDescription="El despacho no tiene líneas." />
                    </Collection.Root>
                ),
            }]}
        />
        </>
    )
}
