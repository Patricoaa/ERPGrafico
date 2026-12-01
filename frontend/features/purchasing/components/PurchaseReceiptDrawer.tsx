"use client"

import { useEffect } from "react"
import { Package } from "lucide-react"
import { DataCell } from "@/components/shared"
import { Collection, useEntityCollection } from "@/components/entity-view"
import { DocumentRefLink, DocumentSheet, SHEET_LEFT } from "@/features/documents"
import { useGlobalModalActions } from "@/components/providers/GlobalModalProvider"
import { usePurchaseReceipt } from "../hooks/usePurchasing"
import { purchaseReceiptLineEntity, purchaseReceiptLineViews, type PurchaseReceiptLine } from "../entity-view/purchaseReceiptLine.entity"

interface PurchaseReceiptDrawerProps {
    id?: number | null
    open: boolean
    onOpenChange: (open: boolean) => void
}

/**
 * Ficha documental de la recepción (GAP-06, ADR-0083): contexto (proveedor, fecha, bodega,
 * OC) + productos con su movimiento de stock + relaciones.
 */
export function PurchaseReceiptDrawer({ id, open, onOpenChange }: PurchaseReceiptDrawerProps) {
    const { receipt, isLoading } = usePurchaseReceipt(id ?? null, open)
    const { setEntityDisplay } = useGlobalModalActions()
    const lines = (receipt?.lines as PurchaseReceiptLine[] | undefined) ?? []
    const collection = useEntityCollection(purchaseReceiptLineEntity, { rows: lines }, { pagination: { mode: "none" } })

    useEffect(() => {
        if (receipt?.id && receipt.display_id) {
            setEntityDisplay('purchasing.purchasereceipt', Number(receipt.id), String(receipt.display_id))
        }
    }, [receipt?.id, receipt?.display_id, setEntityDisplay])

    return (
        <>

            <DocumentSheet
            label="purchasing.purchasereceipt"
            open={open}
            onOpenChange={onOpenChange}
            document={receipt ? { id: Number(receipt.id), display_id: receipt.display_id as string | undefined } : null}
            isLoading={isLoading}
            error={!isLoading && !receipt ? new Error("No se pudo cargar la recepción.") : undefined}
            loadingLabel="Cargando recepción"
            status={receipt ? String(receipt.status) : null}
            auditType="purchase_receipt"
            printable
            context={receipt ? [
                { label: "Proveedor", value: String(receipt.supplier_name ?? "") },
                { label: "Fecha", value: receipt.receipt_date ? <DataCell.Date value={String(receipt.receipt_date)} size="xs" className={SHEET_LEFT} /> : null },
                { label: "Bodega", value: String(receipt.warehouse_name ?? "") },
                {
                    label: "Orden de compra",
                    value: receipt.purchase_order ? (
                        <DocumentRefLink documentRef={receipt.purchase_order_document} />
                    ) : null,
                },
            ] : []}
            sections={[{
                title: "Productos",
                icon: Package,
                content: (
                    <Collection.Root collection={collection} label="Productos">
                        <Collection.View table={purchaseReceiptLineViews.table} emptyTitle="No hay líneas" emptyDescription="La recepción no tiene líneas." />
                    </Collection.Root>
                ),
            }]}
        />
        </>
    )
}
