"use client"

import { CheckCircle2, Circle, Download, FileCheck, FileText, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Banner, MoneyDisplay, Section, SkeletonShell, StatusBadge } from '@/components/shared'
import { deriveF29Phase, useF29Figures } from '@/features/tax'
import { useOnDocumentReturn } from '../../hooks/useOnDocumentReturn'
import { MONTH_NAMES, taxCycleState, type ClosingMonth } from '../../utils/closureModel'

interface TaxClosingPanelProps {
    year: number
    closing: ClosingMonth
    isBusy: boolean
    onOpenDeclaration: () => void
    onReopen: (taxPeriodId: number) => void
}

const PHASE_ACTION = {
    prior: { label: "Declarar F29", icon: FileText },
    payment: { label: "Registrar pago", icon: FileText },
    close: { label: "Cerrar período tributario", icon: FileCheck },
} as const

const money = (amount: number) => <MoneyDisplay amount={amount} showColor={false} />

function StepMark({ done }: { done: boolean }) {
    return done
        ? <CheckCircle2 className="h-4 w-4 text-success-text" aria-hidden />
        : <Circle className="h-4 w-4 text-muted-foreground" aria-hidden />
}

export function TaxClosingPanel({ year, closing, isBusy, onOpenDeclaration, onReopen }: TaxClosingPanelProps) {
    const { tax, acct, month } = closing
    const phase = deriveF29Phase(tax)
    const summary = tax?.declaration_summary
    const state = taxCycleState(closing)
    const { figures, isLoading, isError, refetch } = useF29Figures(year, month, phase !== "prior")
    useOnDocumentReturn(refetch)

    const action = phase === "done" ? null : PHASE_ACTION[phase]
    // Same rule as the former row menu: a first declaration needs an open accounting period.
    const blocked = phase === "prior" && (!acct || acct.status === "CLOSED")
    const acctClosed = acct?.status === "CLOSED"

    return (
        <section aria-label="Cierre tributario" className="surface-panel space-y-5 p-5">
            <header className="flex flex-wrap items-center gap-3">
                <h2 className="text-base font-bold">Cierre tributario</h2>
                <StatusBadge variant="quiet" status={state.key} label={state.label} intent={state.intent} />
                {action && (
                    <Button className="ml-auto" disabled={blocked || isBusy} onClick={onOpenDeclaration}>
                        <action.icon className="mr-2 h-4 w-4" />
                        {action.label}
                    </Button>
                )}
            </header>

            {blocked && (
                <Banner tone="warning">
                    {acct ? "El período contable está cerrado: no se puede declarar el F29." : "Primero inicia el período contable del mes."}
                </Banner>
            )}

            {isLoading ? (
                <SkeletonShell isLoading ariaLabel="Cargando cifras del F29" />
            ) : isError ? (
                <Banner tone="destructive" actions={<Button variant="outline" size="sm" onClick={() => void refetch()}>Reintentar</Button>}>
                    No se pudieron cargar las cifras del F29.
                </Banner>
            ) : figures && (
                <Section title={phase === "prior" ? "Propuesta del mes" : "Declaración registrada"} description={phase === "prior" ? "Desde los documentos emitidos, antes de cargos manuales" : undefined}>
                    <Section.Row variant="stat" title="IVA débito (ventas)" value={money(figures.vatDebit)} />
                    <Section.Row variant="stat" title="IVA crédito (compras)" value={money(figures.vatCredit)} />
                    {figures.carryforward > 0 && <Section.Row variant="stat" title="Remanente del mes anterior" value={money(figures.carryforward)} />}
                    {figures.otherCharges !== null && <Section.Row variant="stat" title="PPM, retenciones y otros" value={money(figures.otherCharges)} />}
                    <Section.Row variant="total" title="Total a pagar" value={money(figures.total)} />
                </Section>
            )}

            <Section title="Pasos">
                <Section.Row leading={<StepMark done={phase !== "prior"} />} title="Declaración" description={summary?.folio_number ? `Folio SII ${summary.folio_number}` : "Revisar la propuesta y registrar la declaración"} />
                <Section.Row
                    leading={<StepMark done={phase === "close" || phase === "done"} />}
                    title="Pago"
                    description={summary ? <>Pagado {money(Number(summary.total_paid))} de {money(Number(summary.vat_to_pay))}</> : "Se registra después de declarar"}
                />
                <Section.Row
                    leading={<StepMark done={phase === "done"} />}
                    title="Cierre"
                    description={phase === "done"
                        ? `Los documentos tributarios de ${MONTH_NAMES[month - 1].toLowerCase()} quedaron bloqueados${tax?.closed_by_name ? ` · cerrado por ${tax.closed_by_name}` : ""}`
                        : "Bloquea los documentos tributarios del mes"}
                />
            </Section>

            <div className="flex flex-wrap items-center gap-2">
                {summary?.document && (
                    <Button variant="outline" size="sm" asChild>
                        <a href={summary.document} target="_blank" rel="noopener noreferrer">
                            <Download className="mr-2 h-4 w-4" />
                            Comprobante F29
                        </a>
                    </Button>
                )}
                {phase === "done" && tax && (
                    <Button variant="outline" size="sm" disabled={acctClosed || isBusy} onClick={() => onReopen(tax.id)}>
                        <Undo2 className="mr-2 h-4 w-4" />
                        Reabrir F29
                    </Button>
                )}
            </div>
            {phase === "done" && acctClosed && (
                <p className="text-xs text-muted-foreground">El F29 no se puede reabrir mientras el período contable esté cerrado.</p>
            )}
        </section>
    )
}
