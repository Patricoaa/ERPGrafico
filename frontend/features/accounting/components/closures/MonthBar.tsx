"use client"

import { useEffect, useRef, type KeyboardEvent } from 'react'
import { CardSurface, StatusBadge } from '@/components/shared'
import { accountingCycleState, MONTH_NAMES, taxCycleState, type ClosingMonth, type CycleState } from '../../utils/closureModel'

interface MonthBarProps {
    months: ClosingMonth[]
    year: number
    selected: number
    /** Month of the server date, only when it belongs to the shown year. */
    currentMonth: number | null
    onSelect: (month: number) => void
}

function CycleLine({ label, title, state }: { label: string; title: string; state: CycleState }) {
    return (
        <div className="flex items-center gap-1 whitespace-nowrap" title={`${title}: ${state.label}`}>
            <span className="text-4xs text-muted-foreground">{label}</span>
            <StatusBadge variant="quiet" size="xs" status={state.key} label={state.short} intent={state.intent} />
        </div>
    )
}

export function MonthBar({ months, year, selected, currentMonth, onSelect }: MonthBarProps) {
    const stripRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        stripRef.current?.querySelector('[aria-checked="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
    }, [selected, year])

    const move = (event: KeyboardEvent) => {
        const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
        if (!step) return
        event.preventDefault()
        const next = ((selected - 1 + step + 12) % 12) + 1
        onSelect(next)
        stripRef.current?.querySelector<HTMLElement>(`[data-month="${next}"]`)?.focus()
    }

    return (
        <div ref={stripRef} role="radiogroup" aria-label={`Meses del ejercicio ${year}`} className="grid shrink-0 grid-cols-[repeat(12,minmax(6.75rem,1fr))] gap-1 overflow-x-auto p-0.5">
            {months.map((m) => {
                const tax = taxCycleState(m)
                const acct = accountingCycleState(m)
                const name = MONTH_NAMES[m.month - 1]
                return (
                    <CardSurface
                        key={m.month}
                        kind="choice"
                        role="radio"
                        selected={m.month === selected}
                        tabIndex={m.month === selected ? 0 : -1}
                        data-month={m.month}
                        aria-label={`${name} ${year}. F29: ${tax.label}. Contable: ${acct.label}`}
                        onClick={() => onSelect(m.month)}
                        onKeyDown={move}
                    >
                        <div className="flex flex-col gap-0.5 px-1.5 py-1.5">
                            <div className="flex items-baseline justify-between gap-1">
                                <span className="text-xs font-bold">{name.slice(0, 3)}</span>
                                {m.month === currentMonth && <span className="text-4xs font-medium text-info-text">Hoy</span>}
                            </div>
                            <CycleLine label="F29" title="Tributario" state={tax} />
                            <CycleLine label="Cont." title="Contable" state={acct} />
                        </div>
                    </CardSurface>
                )
            })}
        </div>
    )
}
