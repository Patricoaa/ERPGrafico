'use client'

import React, { useEffect, useState, useMemo } from 'react'
import { Users, Play, Wand2, Wallet, Trash2, FileText, Split } from 'lucide-react'
import { Collection, useEntityCollection } from '@/components/entity-view'
import { formatCurrency } from '@/lib/money'
import { formatPlainDate } from '@/lib/utils'
import { type TransactionDrawerProps } from '@/features/_shared'
import { useProfitDistribution } from '../hooks'
import { DocumentSheet } from '@/features/documents'
import { Section, type DocumentActionItem } from '@/components/shared'
import { CreateDistributionWizard } from './CreateDistributionWizard'
import { MassPaymentWizard } from './MassPaymentWizard'
import { ProfitDistributionActionModal, type ProfitDistributionActionRequest } from './ProfitDistributionActionModal'
import { useGlobalModals } from '@/components/providers/GlobalModalProvider'
import { distributionPartnerEntity, distributionLineToRow, documentPartnerViews } from '../entity-view/distributionPartner.entity'
import { distributionPartnerActions } from './distributionPartnerActions'

interface ProfitDistributionDrawerProps extends TransactionDrawerProps {
  distributionId?: number
}

/**
 * Ficha documental de la distribución de resultados (ADR-0083): contexto (resultado, año
 * fiscal, acta, notas) + socios + relaciones (asiento, movimientos de socios).
 */
export function ProfitDistributionDrawer({ id, open, onOpenChange, distributionId }: ProfitDistributionDrawerProps) {
  const entityId = id ?? distributionId ?? null
  const { profitDistribution: distribution, isLoading } = useProfitDistribution(entityId)
  const { setEntityDisplay, openEntity } = useGlobalModals()
  const [request, setRequest] = useState<ProfitDistributionActionRequest | null>(null)
  const [wizard, setWizard] = useState<'retake' | 'pay' | null>(null)

  useEffect(() => {
    if (distribution?.id && distribution.display_id) {
      setEntityDisplay('contacts.profitdistributionresolution', distribution.id, distribution.display_id)
    }
  }, [distribution?.id, distribution?.display_id, setEntityDisplay])
  const isProfit = distribution?.is_profit !== false
  const lines = useMemo(() => distribution?.lines ?? [], [distribution?.lines])
  const rows = useMemo(() => lines.map(l => distributionLineToRow(l)), [lines])
  const collection = useEntityCollection(distributionPartnerEntity, { rows }, { pagination: { mode: "none" } })

  const destTotals = useMemo(() => rows.reduce(
    (acc, r) => ({ dividends: acc.dividends + r.dividend, reinvest: acc.reinvest + r.reinvest, retained: acc.retained + r.retained }),
    { dividends: 0, reinvest: 0, retained: 0 },
  ), [rows])
  const totalDistributed = rows.reduce((s, r) => s + r.net, 0)

  const offsetTotal = rows.reduce((s, r) => s + r.offset, 0)
  const offsetPartners = rows.filter(r => r.offset > 0).length

  const hasDividends = destTotals.dividends > 0
  let primaryAction: DocumentActionItem | null = null
  const actions: DocumentActionItem[] = []
  if (distribution) {
    if (distribution.status === 'DRAFT') {
      primaryAction = { id: 'retake', label: 'Retomar proceso', icon: Wand2, onClick: () => setWizard('retake') }
    } else if (distribution.status === 'APPROVED') {
      primaryAction = { id: 'execute', label: 'Ejecutar contablemente', icon: Play, onClick: () => setRequest({ kind: 'execute', distribution }) }
    } else if (distribution.status === 'EXECUTED' && hasDividends) {
      primaryAction = { id: 'pay', label: 'Pagar dividendos', icon: Wallet, onClick: () => setWizard('pay') }
    }
    if (distribution.status === 'DRAFT' || distribution.status === 'APPROVED') {
      actions.push({ id: 'delete', label: 'Eliminar borrador', icon: Trash2, destructive: true, onClick: () => setRequest({ kind: 'delete', distribution }) })
    }
  }

  return (
    <>

      <DocumentSheet
        label="contacts.profitdistributionresolution"
        auditType="profit_distribution"
        open={open}
        onOpenChange={onOpenChange}
        document={distribution ? { id: Number(distribution.id), display_id: distribution.display_id } : null}
        isLoading={isLoading}
        error={!isLoading && !distribution && entityId ? new Error("No se pudo cargar la distribución.") : undefined}
        loadingLabel="Cargando distribución"
        status={distribution?.status ?? null}
        primaryAction={primaryAction}
        actions={actions}
        printable
        drawerSize="100%"
        context={[]}
        sections={distribution ? [
          {
            title: "Resultado",
            icon: FileText,
            content: (
              <Section>
                <Section.Row
                  variant="stat"
                  title={isProfit ? "Utilidad neta" : "Pérdida neta"}
                  value={formatCurrency(Number(distribution.net_result))}
                  valueClassName={isProfit ? "text-success-text" : "text-destructive"}
                  strong
                />
                <Section.Row variant="stat" plain title="Año fiscal" value={distribution.fiscal_year ? String(distribution.fiscal_year) : "—"} />
                <Section.Row variant="stat" plain title="Acta N°" value={distribution.acta_number || "—"} />
                <Section.Row variant="stat" plain title="Fecha" value={distribution.resolution_date ? formatPlainDate(distribution.resolution_date) : "—"} />
                {distribution.notes && <Section.Row variant="stat" plain title="Notas" value={distribution.notes} />}
                {distribution.result_snapshot_available && (
                  <Section.Row
                    title="Resultado del periodo"
                    description="El PDF de la distribución incluye el estado de resultados del ejercicio, tal como estaba al cerrarlo."
                  />
                )}
              </Section>
            ),
          },
          {
            title: "Destino del resultado",
            icon: Split,
            content: (
              <Section>
                {offsetTotal > 0 && (
                  <Section.Row
                    variant="stat"
                    title="Retiros provisorios absorbidos"
                    value={`${formatCurrency(offsetTotal)} · ${offsetPartners === 1 ? "1 socio" : `${offsetPartners} socios`}`}
                    valueClassName="text-warning-text"
                  />
                )}
                <Section.Row variant="stat" title="Dividendos" value={formatCurrency(destTotals.dividends)} />
                <Section.Row variant="stat" title="Reinversión" value={formatCurrency(destTotals.reinvest)} />
                <Section.Row variant="stat" title="Ut. Retenidas" value={formatCurrency(destTotals.retained)} />
                <Section.Row variant="total" title="Total distribuido" value={formatCurrency(totalDistributed)} />
              </Section>
            ),
          },
        ] : []}
        extraTabs={distribution ? [{
          value: 'detail',
          label: 'Detalle',
          icon: Users,
          content: (
            <section aria-label="Detalle de destino" className="space-y-4">
              <Section.Header spaced title="Detalle de destino" icon={Users} />
              <Collection.Root
                collection={collection}
                label="Detalle de destino"
                onOpen={(row) => { if (row.partnerId) openEntity("contacts.partner", row.partnerId) }}
                actions={distributionPartnerActions.forCollection({
                  onViewPartner: (partnerId) => openEntity("contacts.partner", partnerId),
                  onPayDividends: distribution.status === 'EXECUTED' && hasDividends ? () => setWizard('pay') : undefined,
                })}
              >
                <Collection.View table={documentPartnerViews.table} emptyTitle="Sin socios" emptyDescription="La distribución no tiene líneas." />
              </Collection.Root>
            </section>
          ),
        }] : []}
      />

      <ProfitDistributionActionModal
        request={request}
        onClose={() => setRequest(null)}
        onDeleted={() => onOpenChange(false)}
      />
      {distribution && wizard === 'retake' && (
        <CreateDistributionWizard open onOpenChange={(v) => { if (!v) setWizard(null) }} initialResolution={distribution} />
      )}
      {distribution && wizard === 'pay' && (
        <MassPaymentWizard open onOpenChange={(v) => { if (!v) setWizard(null) }} resolution={distribution} />
      )}
    </>
  )
}
