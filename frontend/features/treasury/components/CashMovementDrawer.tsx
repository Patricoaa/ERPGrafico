'use client'

import React, { useEffect, useMemo, type ReactNode } from 'react'
import { FileText, Link2 } from 'lucide-react'
import { DataCell, FormStack, Section } from '@/components/shared'
import { formatCurrency } from '@/lib/money'
import { EntityDrawer, type TransactionDrawerProps } from '@/features/_shared'
import { DocumentPreviewModal, DocumentRelationsTab, SHEET_LEFT, useDocumentOutput } from '@/features/documents'
import { useGlobalModalActions } from '@/components/providers/GlobalModalProvider'
import { useTreasuryMovement } from '@/features/treasury/hooks/useTreasuryMovement'
import { useCashMovementActions } from '@/features/treasury/hooks/useCashMovementActions'
import { movementEndpoints } from '@/features/treasury/lib/movementPath'
import { MovementEndpointValue } from '@/features/treasury/entity-view/movementPath'

interface CashMovementDrawerProps extends TransactionDrawerProps {
  movementId?: number
}

const LABEL = 'treasury.treasurymovement'

function Stat({ title, value, plain }: { title: string; value: ReactNode; plain?: boolean }) {
  const empty = value === null || value === undefined || value === ''
  return <Section.Row variant="stat" title={title} value={empty ? '—' : value} plain={plain} />
}

/**
 * Ficha del movimiento de tesorería (pago, cobro, traspaso — ADR-0083). Lo generan otros flujos y
 * nunca se edita, así que es un `record` (ADR-0172): detalle (monto, medio de pago, origen → destino,
 * fecha, referencia y notas) + relaciones (documentos que paga/cobra, asiento, cheque o lote).
 */
export function CashMovementDrawer({ id, open, onOpenChange, movementId }: CashMovementDrawerProps) {
  const entityId = id ?? movementId ?? null
  const { data: movement, isLoading, isError } = useTreasuryMovement(entityId)
  const { setEntityDisplay } = useGlobalModalActions()
  const displayId = movement?.display_id ?? `#${entityId}`
  const movementType = movement?.movement_type_display ?? movement?.movement_type ?? ''
  const path = movement ? movementEndpoints(movement) : null
  const isOutbound = movement?.movement_type === 'OUTBOUND'

  useEffect(() => {
    if (movement?.id && displayId) setEntityDisplay(LABEL, movement.id, String(displayId))
  }, [movement?.id, displayId, setEntityDisplay])

  const cashActions = useCashMovementActions({ movement })
  const movementDocId = movement?.id
  const outputRef = useMemo(() => (movementDocId ? { label: LABEL, id: movementDocId } : null), [movementDocId])
  const output = useDocumentOutput(outputRef)

  return (
    <>
      <EntityDrawer
        archetype="record"
        label={LABEL}
        record={movement ?? (entityId ? { id: entityId } : null)}
        open={open}
        onOpenChange={onOpenChange}
        isLoading={isLoading || (!movement && !isError)}
        error={isError ? new Error('No se pudo cargar el movimiento.') : undefined}
        status={movement?.status ? { value: movement.status } : undefined}
        actions={cashActions.actions}
        output={outputRef ? { onPreview: output.preview, onDownload: output.download, onPrint: output.print } : undefined}
        auditType="payment"
        identityOptions={{ overrideTitle: String(displayId) }}
      >
        <EntityDrawer.Tabs
          tabs={[
            {
              value: 'detail', label: 'Detalle', icon: FileText,
              content: movement ? (
                <FormStack level="sections">
                  <Section title="Movimiento">
                    <Stat
                      title="Monto"
                      value={
                        <span className={`font-bold tabular-nums ${isOutbound ? 'text-expense' : 'text-income'}`}>
                          {isOutbound ? '-' : '+'}{formatCurrency(Number(movement.amount))}
                        </span>
                      }
                    />
                    <Stat title="Medio de pago" value={[movementType, movement.payment_method_display ?? movement.payment_method].filter(Boolean).join(' · ') || null} plain />
                    <Stat title="Fecha" value={movement.date ? <DataCell.Date value={String(movement.date)} size="xs" className={SHEET_LEFT} /> : null} />
                    <Stat title="Referencia" value={movement.reference || null} plain />
                  </Section>
                  <Section title="Flujo de fondos">
                    <Stat title="Origen" value={path ? <MovementEndpointValue endpoint={path.from} /> : null} plain />
                    <Stat title="Destino" value={path ? <MovementEndpointValue endpoint={path.to} /> : null} plain />
                    <Stat title="Notas" value={movement.notes || movement.justify_reason || null} plain />
                  </Section>
                </FormStack>
              ) : null,
            },
            {
              value: 'relaciones', label: 'Relaciones', icon: Link2, hidden: !movement?.id,
              content: movement ? <DocumentRelationsTab label={LABEL} id={movement.id} rowActions={cashActions.rowActions} /> : null,
            },
          ]}
        />
      </EntityDrawer>
      {outputRef && <DocumentPreviewModal {...output.previewState} title={String(displayId)} />}
      {cashActions.host}
    </>
  )
}
