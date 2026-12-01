"use client"

import { useEffect } from "react"
import { Package } from "lucide-react"
import { DataCell } from "@/components/shared"
import { Collection, useEntityCollection } from "@/components/entity-view"
import { DocumentRefLink, DocumentSheet, SHEET_LEFT } from "@/features/documents"
import { useGlobalModalActions } from "@/components/providers/GlobalModalProvider"
import { useSaleReturn } from "../hooks/useSaleDeliveries"
import { saleReturnLineEntity, saleReturnLineViews, type SaleReturnLine } from "../entity-view/saleReturnLine.entity"
import { getDomainConceptTitle } from "@/lib/entity-registry"

interface SaleReturnDrawerProps {
    id?: number | null
    open: boolean
    onOpenChange: (open: boolean) => void
}

type Row = Record<string, unknown>

/**
 * Ficha documental de la devolución de venta (ADR-0083): contexto (cliente, fecha, bodega,
 * OV) + productos devueltos + relaciones (OV, nota de crédito, movimientos).
 */
export function SaleReturnDrawer({ id, open, onOpenChange }: SaleReturnDrawerProps) {
    const { data: returnData, isLoading } = useSaleReturn(id ?? null, open)
    const { setEntityDisplay } = useGlobalModalActions()
    const r = returnData as Row | undefined

    useEffect(() => {
        if (r?.id && r.display_id) {
            setEntityDisplay('sales.salereturn', Number(r.id), String(r.display_id))
        }
    }, [r?.id, r?.display_id, setEntityDisplay])
    const lines = (r?.lines as SaleReturnLine[] | undefined) ?? []
    const collection = useEntityCollection(saleReturnLineEntity, { rows: lines }, { pagination: { mode: "none" } })

    return (
        <>

            <DocumentSheet
                label="sales.salereturn"
                open={open}
                onOpenChange={onOpenChange}
                document={r ? { id: Number(r.id), display_id: r.display_id as string | undefined } : null}
                title={r?.display_id ? String(r.display_id) : r?.number ? `Devolución ${String(r.number)}` : undefined}
                isLoading={isLoading}
                error={!isLoading && !r ? new Error("No se pudo cargar la devolución.") : undefined}
                loadingLabel="Cargando devolución"
                status={r ? String(r.status) : null}
                printable
                auditType="sale_return"
                context={r ? [
                    { label: "Cliente", value: String(r.customer_name ?? "") },
                    { label: "Fecha", value: r.date ? <DataCell.Date value={String(r.date)} size="xs" className={SHEET_LEFT} /> : null },
                    { label: "Bodega", value: String(r.warehouse_name ?? "") },
                    {
                        label: getDomainConceptTitle('ov'),
                        value: r.sale_order ? (
                            <DocumentRefLink documentRef={r.sale_order_document} />
                        ) : null,
                    },
                ] : []}
                sections={[{
                    title: "Productos",
                    icon: Package,
                    content: (
                        <Collection.Root collection={collection} label="Productos">
                            <Collection.View table={saleReturnLineViews.table} emptyTitle="No hay líneas" emptyDescription="La devolución no tiene líneas." />
                        </Collection.Root>
                    ),
                }]}
            />
        </>
    )
}
