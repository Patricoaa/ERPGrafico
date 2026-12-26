"use client"

import { useState } from 'react'
import { CheckCircle2, Circle, Eye, FileCheck, FileText, Undo2, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useGlobalModals } from '@/components/providers/GlobalModalProvider'
import { Banner, MoneyDisplay, Section, SkeletonShell, StatusBadge } from '@/components/shared'
import { deriveF29Phase, useF29Figures } from '@/features/tax'
import { useOnDocumentReturn } from '../../hooks/useOnDocumentReturn'
import { formatPlainDate } from '@/lib/utils'
import { MONTH_NAMES, taxCycleState, type ClosingMonth } from '../../utils/closureModel'

interface TaxClosingPanelProps {
    year: number
    closing: ClosingMonth
    isBusy: boolean
    onOpenDeclaration: () => void
    onReopen: (taxPeriodId: number) => void
}

/** Las tres filas que siempre aparecen; remanente y otros cargos dependen del mes. */
const FIGURES_PLACEHOLDER = { vatDebit: 0, vatCredit: 0, carryforward: 0, otherCharges: null, total: 0 }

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
    const shownFigures = isLoading ? FIGURES_PLACEHOLDER : figures
    useOnDocumentReturn(refetch)
    const { openEntity } = useGlobalModals()
    const [showPayments, setShowPayments] = useState(false)
    const payments = summary?.payments ?? []

    // Same rule as the former row menu: a first declaration needs an open accounting period.
    const blocked = phase === "prior" && (!acct || acct.status === "CLOSED")
    const acctClosed = acct?.status === "CLOSED"

    return (
        <section aria-label="Cierre tributario" className="surface-panel space-y-5 p-5">
            <header className="flex flex-wrap items-center gap-3">
                <h2 className="text-base font-bold">Cierre tributario</h2>
                <StatusBadge variant="quiet" status={state.key} label={state.label} intent={state.intent} />
                {phase !== "done" && (
                    <Button className="w-full sm:ml-auto sm:w-auto" disabled={phase !== "close" || isBusy} onClick={onOpenDeclaration}>
                        <FileCheck className="mr-2 h-4 w-4" />
                        Cerrar período tributario
                    </Button>
                )}
            </header>

            {blocked && (
                <Banner tone="warning">
                    {acct ? "El período contable está cerrado: no se puede declarar el F29." : "Primero inicia el período contable del mes."}
                </Banner>
            )}

            {isError && !isLoading ? (
                <Banner tone="destructive" actions={<Button variant="outline" size="sm" onClick={() => void refetch()}>Reintentar</Button>}>
                    No se pudieron cargar las cifras del F29.
                </Banner>
            ) : shownFigures && (
                <SkeletonShell isLoading={isLoading} ariaLabel="Cargando cifras del F29">
                    <Section title={phase === "prior" ? "Propuesta del mes" : "Declaración registrada"} description={phase === "prior" ? "Desde los documentos emitidos, antes de cargos manuales" : undefined}>
                        <Section.Row variant="stat" title="IVA débito (ventas)" value={money(shownFigures.vatDebit)} />
                        <Section.Row variant="stat" title="IVA crédito (compras)" value={money(shownFigures.vatCredit)} />
                        {shownFigures.carryforward > 0 && <Section.Row variant="stat" title="Remanente del mes anterior" value={money(shownFigures.carryforward)} />}
                        {shownFigures.otherCharges !== null && <Section.Row variant="stat" title="PPM, retenciones y otros" value={money(shownFigures.otherCharges)} />}
                        <Section.Row variant="total" title="Total a pagar" value={money(shownFigures.total)} />
                    </Section>
                </SkeletonShell>
            )}

            <Section title="Pasos">
                <Section.Row
                    leading={<StepMark done={phase !== "prior"} />}
                    title="Declaración"
                    description={summary?.folio_number ? `Folio SII ${summary.folio_number}` : "Revisar la propuesta y registrar la declaración"}
                    actions={<>
                        {phase === "prior" && (
                            <Section.Action text="Declarar F29" icon={FileText} variant="outline" disabled={blocked || isBusy} onClick={onOpenDeclaration} />
                        )}
                        {summary?.document && (
                            <Button variant="ghost" size="icon" className="h-control-xs w-7 shrink-0" asChild>
                                <a href={summary.document} target="_blank" rel="noopener noreferrer" aria-label="Ver comprobante F29" title="Ver comprobante F29">
                                    <Eye className="h-3.5 w-3.5" aria-hidden />
                                </a>
                            </Button>
                        )}
                    </>}
                />
                <Section.Row
                    leading={<StepMark done={phase === "close" || phase === "done"} />}
                    title="Pago"
                    description={summary ? <>Pagado {money(Number(summary.total_paid))} de {money(Number(summary.vat_to_pay))}</> : "Se registra después de declarar"}
                    actions={phase === "payment" && (
                        <Section.Action text="Registrar pago" icon={Wallet} variant="outline" disabled={isBusy} onClick={onOpenDeclaration} />
                    )}
                    expand={payments.length > 0 ? {
                        label: `Ver ${payments.length} ${payments.length === 1 ? "pago" : "pagos"}`,
                        expanded: showPayments,
                        onToggle: () => setShowPayments((v) => !v),
                        content: (
                            <ul>
                                {payments.map((payment) => (
                                    <li key={payment.id}>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-auto w-full justify-start gap-3 px-2 py-1 text-left text-xs font-normal"
                                            disabled={payment.movement_id === null}
                                            onClick={() => { if (payment.movement_id !== null) openEntity("treasury.treasurymovement", payment.movement_id) }}
                                        >
                                            <span className="min-w-0 flex-1 truncate">{payment.movement_code ?? "Sin movimiento"} · {payment.payment_method_display}</span>
                                            <span className="shrink-0 text-muted-foreground tabular-nums">{formatPlainDate(payment.payment_date)}</span>
                                            <MoneyDisplay amount={payment.amount} showColor={false} className="shrink-0 text-xs" />
                                        </Button>
                                    </li>
                                ))}
                            </ul>
                        ),
                    } : undefined}
                />
                <Section.Row
                    leading={<StepMark done={phase === "done"} />}
                    title="Cierre"
                    description={phase === "done"
                        ? `Los documentos tributarios de ${MONTH_NAMES[month - 1].toLowerCase()} quedaron bloqueados${tax?.closed_by_name ? ` · cerrado por ${tax.closed_by_name}` : ""}`
                        : "Bloquea los documentos tributarios del mes"}
                />
            </Section>

            {phase === "done" && tax && (
                <Button variant="outline" size="sm" disabled={acctClosed || isBusy} onClick={() => onReopen(tax.id)}>
                    <Undo2 className="mr-2 h-4 w-4" />
                    Reabrir F29
                </Button>
            )}
            {phase === "done" && acctClosed && (
                <p className="text-xs text-muted-foreground">Para reabrir el F29, reabre primero el período contable.</p>
            )}
        </section>
    )
}
