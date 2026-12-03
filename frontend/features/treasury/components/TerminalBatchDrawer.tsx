'use client'

import React, { useEffect, useMemo, type ReactNode } from 'react'
import { FileText, Link2 } from 'lucide-react'
import { DataCell, FormStack, Section } from '@/components/shared'
import { formatCurrency } from '@/lib/money'
import { EntityDrawer, type TransactionDrawerProps } from '@/features/_shared'
import { DocumentPreviewModal, DocumentRelationsTab, SHEET_LEFT, useDocumentOutput } from '@/features/documents'
import { useGlobalModalActions } from '@/components/providers/GlobalModalProvider'
import { useTerminalBatch } from '@/features/treasury/hooks/useTerminalBatch'

interface TerminalBatchDrawerProps extends TransactionDrawerProps {
  batchId?: number
}

const LABEL = 'treasury.terminalbatch'

function Stat({ title, value, plain }: { title: string; value: ReactNode; plain?: boolean }) {
  const empty = value === null || value === undefined || value === ''
  return <Section.Row variant="stat" title={title} value={empty ? '—' : value} plain={plain} />
}

/**
 * Ficha del lote de terminal (ADR-0083). Lo genera la sincronización y nunca se edita, así que es un
 * `record` (ADR-0172): detalle (bruto, neto a depositar, proveedor y medio, período, notas) +
 * relaciones (cobros incluidos, depósito, factura del proveedor).
 */
export function TerminalBatchDrawer({ id, open, onOpenChange, batchId }: TerminalBatchDrawerProps) {
  const entityId = id ?? batchId ?? null
  const { data: batch, isLoading, isError } = useTerminalBatch(entityId)
  const { setEntityDisplay } = useGlobalModalActions()

  useEffect(() => {
    if (batch?.id && batch.display_id) setEntityDisplay(LABEL, batch.id, batch.display_id)
  }, [batch?.id, batch?.display_id, setEntityDisplay])

  const batchDocId = batch?.id
  const outputRef = useMemo(() => (batchDocId ? { label: LABEL, id: batchDocId } : null), [batchDocId])
  const output = useDocumentOutput(outputRef)
  const title = batch?.display_id ?? `#${entityId}`

  return (
    <>
      <EntityDrawer
        archetype="record"
        label={LABEL}
        record={batch ?? (entityId ? { id: entityId } : null)}
        open={open}
        onOpenChange={onOpenChange}
        isLoading={isLoading || (!batch && !isError)}
        error={isError ? new Error('No se pudo cargar el lote.') : undefined}
        status={batch?.status ? { value: batch.status } : undefined}
        output={outputRef ? { onPreview: output.preview, onDownload: output.download, onPrint: output.print } : undefined}
        auditType="terminal_batch"
        identityOptions={{ overrideTitle: title }}
      >
        <EntityDrawer.Tabs
          tabs={[
            {
              value: 'detail', label: 'Detalle', icon: FileText,
              content: batch ? (
                <FormStack level="sections">
                  <Section title="Montos">
                    <Stat title="Monto bruto" value={<span className="tabular-nums">{formatCurrency(Number(batch.gross_amount))}</span>} />
                    <Stat title="Neto a depositar" value={<span className="font-bold tabular-nums text-income">{formatCurrency(Number(batch.net_amount))}</span>} />
                  </Section>
                  <Section title="Lote">
                    <Stat title="Proveedor · medio" value={[batch.provider_name ?? batch.provider, batch.payment_method].filter(Boolean).join(' · ') || null} plain />
                    <Stat
                      title="Período"
                      value={
                        <span className="inline-flex items-center gap-1">
                          <DataCell.Date value={batch.sales_date} size="xs" className={SHEET_LEFT} />
                          <span aria-hidden>→</span>
                          <DataCell.Date value={batch.sales_date_end ?? batch.sales_date} size="xs" className={SHEET_LEFT} />
                        </span>
                      }
                    />
                    <Stat title="Notas" value={batch.notes || null} plain />
                  </Section>
                </FormStack>
              ) : null,
            },
            {
              value: 'relaciones', label: 'Relaciones', icon: Link2, hidden: !batch?.id,
              content: batch ? <DocumentRelationsTab label={LABEL} id={batch.id} /> : null,
            },
          ]}
        />
      </EntityDrawer>
      {outputRef && <DocumentPreviewModal {...output.previewState} title={title} />}
    </>
  )
}
