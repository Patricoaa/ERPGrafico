import { FileText, Scale } from 'lucide-react'
import type { SectionChecklistDocumentLabel, SectionChecklistItem } from '@/components/shared'
import { getEntityMetadata } from '@/lib/entity-registry'
import { cuadreAttentionHref } from '@/lib/fiscal-match'
import type { AccountingPeriodStatus } from '../api/accountingApi'

/** CTA de estado cero: enlace ghost a la lista de la entidad, con su icono a la izquierda. */
function zeroStateAction(label: SectionChecklistDocumentLabel, text: string): SectionChecklistItem['action'] {
    const meta = getEntityMetadata(label)
    return meta?.listUrl
        ? { text, href: meta.listUrl, variant: 'ghost', icon: meta.icon }
        : undefined
}

export function buildCloseChecklist(status: AccountingPeriodStatus, year: number, month: number, openF29: () => void): { required: SectionChecklistItem[]; suggested: SectionChecklistItem[] } {
    const pendingPayrolls = Math.max(status.payroll_count - status.payroll_posted_count, 0)
    const fiscalMismatches = status.fiscal_mismatches?.count ?? 0
    const pendingStatements = Math.max(status.reconciliation_count - status.reconciliation_confirmed_count, 0)

    return {
        required: [
            {
                key: 'f29',
                title: 'Período tributario (F29) cerrado',
                passed: status.tax_period_closed,
                detail: status.tax_period_closed ? undefined : 'Declare, pague y cierre el F29 del mes',
                action: status.tax_period_closed ? undefined : { text: 'Abrir F29', onClick: openF29, variant: 'ghost', icon: FileText },
            },
            {
                key: 'entries',
                title: 'Sin asientos en borrador',
                passed: status.draft_entries_count === 0,
                detail: status.draft_entries_count > 0 ? `${status.draft_entries_count} asiento(s) en borrador` : undefined,
                pending: { label: 'accounting.journalentry', documents: status.draft_entries, total: status.draft_entries_count },
            },
            {
                key: 'invoices',
                title: 'Sin facturas en borrador',
                passed: status.draft_invoices_count === 0,
                detail: status.draft_invoices_count > 0 ? `${status.draft_invoices_count} factura(s) en borrador` : undefined,
                pending: { label: 'billing.invoice', documents: status.draft_invoices, total: status.draft_invoices_count },
            },
        ],
        suggested: [
            {
                key: 'payrolls',
                title: 'Nóminas del mes contabilizadas',
                passed: status.payroll_count > 0 && pendingPayrolls === 0,
                detail: status.payroll_count > 0
                    ? `${status.payroll_count} nómina(s) creadas, ${status.payroll_posted_count} contabilizada(s)`
                    : 'Sin nóminas creadas',
                action: status.payroll_count === 0 ? zeroStateAction('hr.payroll', 'Ir a liquidaciones de sueldo') : undefined,
                pending: { label: 'hr.payroll', documents: status.unposted_payrolls, total: pendingPayrolls },
            },
            {
                key: 'statements',
                title: 'Conciliaciones bancarias confirmadas',
                passed: status.reconciliation_count > 0 && pendingStatements === 0,
                detail: status.reconciliation_count > 0
                    ? `${status.reconciliation_confirmed_count} de ${status.reconciliation_count} conciliación(es) confirmada(s)`
                    : 'Sin conciliaciones bancarias en el período',
                action: status.reconciliation_count === 0 ? zeroStateAction('treasury.bankstatement', 'Ir a conciliaciones') : undefined,
                pending: { label: 'treasury.bankstatement', documents: status.unconfirmed_statements, total: pendingStatements },
            },
            {
                key: 'fiscal',
                title: 'Cuadre sin diferencias',
                passed: fiscalMismatches === 0,
                detail: fiscalMismatches > 0 ? `${fiscalMismatches} diferencia(s) con TUU o el SII` : undefined,
                action: fiscalMismatches > 0
                    ? { text: 'Ir al cuadre', href: cuadreAttentionHref(year, month), variant: 'ghost', icon: Scale }
                    : undefined,
            },
        ],
    }
}
