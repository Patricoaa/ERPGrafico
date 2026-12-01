"use client"

import { useEffect } from "react"
import { Package } from "lucide-react"
import { DataCell } from "@/components/shared"
import { Collection, useEntityCollection } from "@/components/entity-view"
import { DocumentRefLink, DocumentSheet, SHEET_LEFT } from "@/features/documents"
import { useGlobalModalActions } from "@/components/providers/GlobalModalProvider"
import { usePurchaseReturn } from "../hooks/usePurchasing"
import { purchaseReturnLineEntity, purchaseReturnLineViews, type PurchaseReturnLine } from "../entity-view/purchaseReturnLine.entity"

interface PurchaseReturnDrawerProps {
    returnId?: number | null
    id?: number | null
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess?: () => void
}

type Row = Record<string, unknown>

/**
 * Ficha documental de la devolución de compra (ADR-0083): contexto (proveedor, fecha,
 * bodega, OC) + productos devueltos + relaciones (OC, nota de crédito, movimientos).
 */
export function PurchaseReturnDrawer({ returnId, id, open, onOpenChange }: PurchaseReturnDrawerProps) {
    const entityId = returnId ?? id ?? null
    const { returnData, isLoading } = usePurchaseReturn(entityId, open)
    const { setEntityDisplay } = useGlobalModalActions()
    const r = returnData as Row | undefined
    const lines = (r?.lines as PurchaseReturnLine[] | undefined) ?? []
    const collection = useEntityCollection(purchaseReturnLineEntity, { rows: lines }, { pagination: { mode: "none" } })

    useEffect(() => {
        if (r?.id && r.display_id) {
            setEntityDisplay('purchasing.purchasereturn', Number(r.id), String(r.display_id))
        }
    }, [r?.id, r?.display_id, setEntityDisplay])

    return (
        <>

            <DocumentSheet
                label="purchasing.purchasereturn"
                open={open}
                onOpenChange={onOpenChange}
                document={r ? { id: Number(r.id), display_id: r.display_id as string | undefined } : null}
                title={r ? String(r.display_id ?? `Devolución ${String(r.number)}`) : undefined}
                isLoading={isLoading}
                error={!isLoading && !r ? new Error("No se pudo cargar la devolución.") : undefined}
                loadingLabel="Cargando devolución"
                status={r ? String(r.status) : null}
                printable
                auditType="purchase_return"
                context={r ? [
                    { label: "Proveedor", value: String(r.supplier_name ?? "") },
                    { label: "Fecha", value: r.return_date ? <DataCell.Date value={String(r.return_date)} size="xs" className={SHEET_LEFT} /> : null },
                    { label: "Bodega", value: String(r.warehouse_name ?? "") },
                    {
                        label: "Orden de compra",
                        value: r.purchase_order ? (
                            <DocumentRefLink documentRef={r.purchase_order_document} />
                        ) : null,
                    },
                ] : []}
                sections={[{
                    title: "Productos",
                    icon: Package,
                    content: (
                        <Collection.Root collection={collection} label="Productos">
                            <Collection.View table={purchaseReturnLineViews.table} emptyTitle="No hay líneas" emptyDescription="La devolución no tiene líneas." />
                        </Collection.Root>
                    ),
                }]}
            />
        </>
    )
}
