'use client'

import React, { useEffect } from 'react'
import { DataCell } from '@/components/shared'
import { type TransactionDrawerProps } from '@/features/_shared'
import { DocumentRefLink, DocumentSheet, SHEET_LEFT } from '@/features/documents'
import { useGlobalModalActions } from '@/components/providers/GlobalModalProvider'
import { useStockMove } from '@/features/inventory/hooks/useStockMoves'

interface StockMoveDrawerProps extends TransactionDrawerProps {
    stockMoveId?: number
}

/**
 * Ficha documental del movimiento de stock (ADR-0083): contexto (producto, cantidad,
 * origen → destino, fecha, descripción) + relaciones (documento que lo originó, asiento).
 */
export function StockMoveDrawer({ id, open, onOpenChange, stockMoveId }: StockMoveDrawerProps) {
    const entityId = id ?? stockMoveId ?? null
    const { data: move, isLoading, isError } = useStockMove(entityId)
    const { setEntityDisplay } = useGlobalModalActions()
    const productId = Number((move as unknown as Record<string, unknown> | undefined)?.product) || null

    useEffect(() => {
        if (move?.id && move.display_id) {
            setEntityDisplay('inventory.stockmove', move.id, move.display_id)
        }
    }, [move?.id, move?.display_id, setEntityDisplay])

    return (
        <>

            <DocumentSheet
                label="inventory.stockmove"
                open={open}
                onOpenChange={onOpenChange}
                document={move ?? null}
                isLoading={isLoading}
                error={isError ? new Error("No se pudo cargar el movimiento.") : undefined}
                loadingLabel="Cargando movimiento de stock"
                printable
                auditType="stock_move"
                context={move ? [
                    {
                        label: "Producto",
                        value: productId
                            ? <DocumentRefLink label="inventory.product" id={productId} display={move.product_name} mono={false} />
                            : move.product_name,
                    },
                    { label: "Cantidad", value: <span className="tabular-nums">{move.quantity} {move.uom_name ?? ''}</span> },
                    { label: "Origen → destino", value: `${move.source_location_name} → ${move.destination_location_name}` },
                    { label: "Fecha", value: move.date ? <DataCell.Date value={move.date} size="xs" className={SHEET_LEFT} /> : null },
                    { label: "Descripción", value: move.description || null, span: 4 },
                ] : []}
            />
        </>
    )
}
