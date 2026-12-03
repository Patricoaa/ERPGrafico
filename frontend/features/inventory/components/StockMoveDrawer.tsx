'use client'

import React, { useEffect, useMemo, type ReactNode } from 'react'
import { FileText, Link2 } from 'lucide-react'
import { DataCell, FormStack, Section } from '@/components/shared'
import { EntityDrawer, type TransactionDrawerProps } from '@/features/_shared'
import { DocumentPreviewModal, DocumentRefLink, DocumentRelationsTab, SHEET_LEFT, useDocumentOutput } from '@/features/documents'
import { useGlobalModalActions } from '@/components/providers/GlobalModalProvider'
import { useStockMove } from '@/features/inventory/hooks/useStockMoves'

interface StockMoveDrawerProps extends TransactionDrawerProps {
    stockMoveId?: number
}

const LABEL = 'inventory.stockmove'

function Stat({ title, value, plain }: { title: string; value: ReactNode; plain?: boolean }) {
    const empty = value === null || value === undefined || value === ''
    return <Section.Row variant="stat" title={title} value={empty ? '—' : value} plain={plain} />
}

/**
 * Ficha del movimiento de stock (ADR-0083). Lo generan otros flujos y nunca se edita, así que es un
 * `record` (ADR-0172): detalle (producto, cantidad, origen → destino, fecha, descripción) +
 * relaciones (documento que lo originó, asiento).
 */
export function StockMoveDrawer({ id, open, onOpenChange, stockMoveId }: StockMoveDrawerProps) {
    const entityId = id ?? stockMoveId ?? null
    const { data: move, isLoading, isError } = useStockMove(entityId)
    const { setEntityDisplay } = useGlobalModalActions()
    const productId = Number((move as unknown as Record<string, unknown> | undefined)?.product) || null

    useEffect(() => {
        if (move?.id && move.display_id) setEntityDisplay(LABEL, move.id, move.display_id)
    }, [move?.id, move?.display_id, setEntityDisplay])

    const moveDocId = move?.id
    const outputRef = useMemo(() => (moveDocId ? { label: LABEL, id: moveDocId } : null), [moveDocId])
    const output = useDocumentOutput(outputRef)
    const title = move?.display_id ?? `#${entityId}`

    return (
        <>
            <EntityDrawer
                archetype="record"
                label={LABEL}
                record={move ?? (entityId ? { id: entityId } : null)}
                open={open}
                onOpenChange={onOpenChange}
                isLoading={isLoading || (!move && !isError)}
                error={isError ? new Error('No se pudo cargar el movimiento.') : undefined}
                output={outputRef ? { onPreview: output.preview, onDownload: output.download, onPrint: output.print } : undefined}
                auditType="stock_move"
                identityOptions={{ overrideTitle: title }}
            >
                <EntityDrawer.Tabs
                    tabs={[
                        {
                            value: 'detail', label: 'Detalle', icon: FileText,
                            content: move ? (
                                <FormStack level="sections">
                                    <Section title="Movimiento">
                                        <Stat
                                            title="Producto"
                                            value={productId
                                                ? <DocumentRefLink label="inventory.product" id={productId} display={move.product_name} mono={false} />
                                                : move.product_name}
                                            plain
                                        />
                                        <Stat title="Cantidad" value={<span className="tabular-nums">{move.quantity} {move.uom_name ?? ''}</span>} />
                                        <Stat title="Fecha" value={move.date ? <DataCell.Date value={move.date} size="xs" className={SHEET_LEFT} /> : null} />
                                    </Section>
                                    <Section title="Traslado">
                                        <Stat title="Origen" value={move.source_location_name} plain />
                                        <Stat title="Destino" value={move.destination_location_name} plain />
                                        <Stat title="Descripción" value={move.description || null} plain />
                                    </Section>
                                </FormStack>
                            ) : null,
                        },
                        {
                            value: 'relaciones', label: 'Relaciones', icon: Link2, hidden: !move?.id,
                            content: move ? <DocumentRelationsTab label={LABEL} id={move.id} /> : null,
                        },
                    ]}
                />
            </EntityDrawer>
            {outputRef && <DocumentPreviewModal {...output.previewState} title={title} />}
        </>
    )
}
