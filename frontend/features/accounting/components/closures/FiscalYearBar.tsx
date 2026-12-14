"use client"

import { ChevronLeft, ChevronRight, Lock, LockOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LabeledSelect, ToolbarCreateButton } from '@/components/shared'
import { cn } from '@/lib/utils'
import type { ClosingMonth } from '../../utils/closureModel'

interface FiscalYearBarProps {
    /** Newest first. */
    years: number[]
    year: number
    onYearChange: (year: number) => void
    months: ClosingMonth[] | null
    isClosed: boolean
    canClose: boolean
    isBusy: boolean
    onCloseYear: () => void
    onReopenYear: () => void
}

function Progress({ label, months, pick }: { label: string; months: ClosingMonth[]; pick: (m: ClosingMonth) => boolean }) {
    const done = months.filter(pick).length
    return (
        <div className="w-36 space-y-1">
            <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">{label}</span>
                <span className="font-mono font-semibold tabular-nums">{done}/12</span>
            </div>
            <div className="grid grid-cols-12 gap-0.5" aria-hidden>
                {months.map((m) => <span key={m.month} className={cn("h-1 rounded-full", pick(m) ? "bg-success" : "bg-secondary")} />)}
            </div>
        </div>
    )
}

/**
 * Year bar of the closings screen: counters on the left, year selector in the middle,
 * year actions on the right. Below `xl` it stacks with the selector first.
 */
export function FiscalYearBar({ years, year, onYearChange, months, isClosed, canClose, isBusy, onCloseYear, onReopenYear }: FiscalYearBarProps) {
    const index = years.indexOf(year)
    const older = years[index + 1]
    const newer = years[index - 1]

    return (
        <div className="flex shrink-0 flex-col gap-3 xl:grid xl:grid-cols-[1fr_auto_1fr] xl:items-center xl:gap-6">
            <div className="order-2 flex min-w-0 flex-wrap items-center gap-6 xl:order-1 xl:justify-self-start">
                {months && (
                    <>
                        <Progress label="Tributario" months={months} pick={(m) => m.tax?.status === "CLOSED"} />
                        <Progress label="Contable" months={months} pick={(m) => m.acct?.status === "CLOSED"} />
                    </>
                )}
            </div>

            <div className="order-1 flex items-center gap-1 xl:order-2 xl:justify-self-center">
                <Button variant="ghost" size="icon" aria-label="Ejercicio anterior" disabled={older === undefined} onClick={() => onYearChange(older)}>
                    <ChevronLeft className="h-4 w-4" />
                </Button>
                <LabeledSelect
                    variant="inline"
                    aria-label="Ejercicio"
                    value={String(year)}
                    onChange={(value) => onYearChange(Number(value))}
                    options={years.map((y) => ({ value: String(y), label: `Ejercicio ${y}` }))}
                />
                <Button variant="ghost" size="icon" aria-label="Ejercicio siguiente" disabled={newer === undefined} onClick={() => onYearChange(newer)}>
                    <ChevronRight className="h-4 w-4" />
                </Button>
            </div>

            <div className="order-3 flex min-w-0 flex-wrap items-center gap-2 xl:justify-self-end">
                {isClosed ? (
                    <Button variant="outline" disabled={isBusy} onClick={onReopenYear}>
                        <LockOpen className="mr-2 h-4 w-4" />
                        Reabrir ejercicio
                    </Button>
                ) : (
                    <Button
                        variant={canClose ? "default" : "outline"}
                        disabled={!canClose || isBusy}
                        title={canClose ? undefined : "Faltan períodos por cerrar"}
                        onClick={onCloseYear}
                    >
                        <Lock className="mr-2 h-4 w-4" />
                        Cerrar ejercicio
                    </Button>
                )}
                <ToolbarCreateButton href="/accounting/closures?modal=new" label="Nuevo Ejercicio Fiscal" />
            </div>
        </div>
    )
}
