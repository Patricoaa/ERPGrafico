"use client"

import { useEffect, useState } from "react"
import { Ban, Check, Package } from "lucide-react"
import { toast } from "sonner"
import { ActionConfirmModal, DataCell } from "@/components/shared"
import { Collection, useEntityCollection } from "@/components/entity-view"
import { DocumentSheet, SHEET_LEFT } from "@/features/documents"
import { formatCurrency } from "@/lib/money"
import { useGlobalModalActions } from "@/components/providers/GlobalModalProvider"
import { showApiError } from "@/lib/errors"
import { useInventoryDocument, useInventoryDocumentMutations } from "../hooks/useInventoryDocuments"
import { inventoryDocumentDetailEntity, inventoryDocumentDetailViews } from "../entity-view/inventoryDocumentDetail.entity"

interface InventoryDocumentDrawerProps {
    documentId?: number | null
    id?: number | null
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess?: () => void
}

/**
 * Ficha documental del documento de inventario (ADR-0083): contexto (tipo, fecha, contacto,
 * referencia, notas) + detalle de productos + relaciones (origen y movimientos). Confirmar
 * (borrador) y anular (confirmado) van en el menú de acciones.
 */
export function InventoryDocumentDrawer({ documentId, id, open, onOpenChange, onSuccess }: InventoryDocumentDrawerProps) {
    const entityId = documentId ?? id ?? null
    const { data: document, isLoading, isError } = useInventoryDocument(entityId)
    const { confirmDocument, isConfirming, annulDocument, isAnnulling } = useInventoryDocumentMutations(entityId ?? undefined)
    const { setEntityDisplay } = useGlobalModalActions()
    const [confirmAnnul, setConfirmAnnul] = useState(false)
    const linesCollection = useEntityCollection(inventoryDocumentDetailEntity, { rows: document?.details ?? [] }, { pagination: { mode: "none" } })

    useEffect(() => {
        if (document?.id && document.display_id) {
            setEntityDisplay('inventory.inventorydocument', document.id, document.display_id)
        }
    }, [document?.id, document?.display_id, setEntityDisplay])

    const run = async (action: () => Promise<unknown>, ok: string, fail: string) => {
        try {
            await action()
            toast.success(ok)
            onSuccess?.()
        } catch (error) {
            showApiError(error, fail)
        }
    }

    const title = document ? `${document.document_type_display} ${document.display_id}` : "Documento de Inventario"
    const primaryAction = document?.status === "DRAFT" && entityId ? {
        id: "confirm", label: "Confirmar documento", icon: Check, disabled: isConfirming,
        onClick: () => void run(() => confirmDocument(entityId), "Documento confirmado con éxito y stock actualizado.", "Error al confirmar documento"),
    } : null
    const actions = document?.status === "CONFIRMED" && entityId ? [{
        id: "annul", label: "Anular documento", icon: Ban, destructive: true, disabled: isAnnulling,
        onClick: () => setConfirmAnnul(true),
    }] : []

    return (
        <>

            <DocumentSheet
                label="inventory.inventorydocument"
                open={open}
                onOpenChange={onOpenChange}
                document={document ?? null}
                title={title}
                isLoading={isLoading}
                error={isError ? new Error("No se pudo cargar el documento.") : undefined}
                loadingLabel="Cargando documento"
                status={document?.status ?? null}
                auditType="inventory_document"
                primaryAction={primaryAction}
                actions={actions}
                printable
                context={document ? [
                    { label: "Tipo", value: document.document_type_display },
                    { label: "Fecha", value: document.date ? <DataCell.Date value={document.date} size="xs" className={SHEET_LEFT} /> : null },
                    { label: "Contacto", value: document.partner_name || null },
                    { label: "Referencia", value: document.reference ? <span className="font-mono">{document.reference}</span> : null },
                    { label: "Notas", value: document.notes || null, span: 4, hidden: !document.notes },
                ] : []}
                sections={[{
                    title: "Productos",
                    icon: Package,
                    content: (
                        <Collection.Root collection={linesCollection} label="Productos">
                            <Collection.View table={inventoryDocumentDetailViews.table} emptyTitle="Sin líneas" emptyDescription="El documento no tiene productos." />
                        </Collection.Root>
                    ),
                }]}
            />
            <ActionConfirmModal
                open={confirmAnnul}
                onOpenChange={setConfirmAnnul}
                title="Anular documento"
                description="Se revertirá el movimiento de stock de este documento. Esta acción no se puede deshacer."
                variant="destructive"
                confirmText="Anular documento"
                onConfirm={async () => {
                    setConfirmAnnul(false)
                    if (entityId) await run(() => annulDocument(entityId), "Documento anulado con éxito.", "Error al anular documento")
                }}
            />
        </>
    )
}
