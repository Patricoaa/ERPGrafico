"use client"

import {
    EMPTY,
    formatMoneyValue,
    registerValueKind,
    type Accessor,
    type FieldBuilders,
    type FieldDef,
    type FieldMeta,
    type ValueRenderProps,
} from "@/components/entity-view"
import { DataCell, StatusBadge } from "@/components/shared"
import { cn } from "@/lib/utils"
import { PART_STATE_LABELS, partStateValue, type PartState } from "@/lib/fiscal-match"

/**
 * Una parte (ERP, TUU o SII) de un grupo de cuadre: su monto o, si no lo tiene, su estado.
 * `emphasis`: `match` = repite el monto del ERP (se atenúa), `alert` = es el monto que hay que revisar.
 */
export interface FiscalMatchPartValue {
    state: PartState
    amount: string | null
    emphasis?: "match" | "alert"
}

/**
 * Extensión de la feature (ADR-0087 §3): los montos de las tres partes se comparan en columnas; el
 * motivo del descuadre va en una sola etiqueta (`status`). Solo la usa `fiscalMatch.entity.ts`.
 */
declare module "@/components/entity-view/core/value-kinds" {
    interface ValueKinds {
        fiscalMatchPart: { value: FiscalMatchPartValue; options: Record<never, never> }
        /** Tipo de documento: etiqueta corta de ancho propio (un `text` tomaría todo el ancho sobrante). */
        fiscalMatchType: { value: string | null; options: Record<never, never> }
    }
}

const EMPHASIS_CLASS = { match: "text-muted-foreground", alert: "text-warning-text" } as const

const formatPart = (v: FiscalMatchPartValue): string =>
    v.amount === null ? PART_STATE_LABELS[v.state] : formatMoneyValue(v.amount)

function FiscalMatchPartCell({ value, align }: ValueRenderProps<"fiscalMatchPart">) {
    if (value.amount !== null) {
        return (
            <DataCell.Currency
                value={value.amount}
                align={align}
                weight={value.emphasis === "alert" ? "bold" : undefined}
                className={value.emphasis && EMPHASIS_CLASS[value.emphasis]}
            />
        )
    }
    if (value.state === "NOT_APPLICABLE") return <DataCell.Empty align={align} />
    const badge = partStateValue(value.state)
    return (
        <div className={cn("flex min-h-5 w-full items-center", align === "end" && "justify-end")}>
            <StatusBadge status={badge.status} label={badge.label} intent={badge.intent} variant="quiet" size="sm" />
        </div>
    )
}

let registered = false

/** Idempotente; se ejecuta al evaluarse el módulo (la única vía al constructor). */
export function registerFiscalMatchValueKinds(): void {
    if (registered) return
    registered = true
    registerValueKind("fiscalMatchPart", {
        format: formatPart,
        sortValue: (v) => (v.amount === null ? null : Number(v.amount)),
        align: "end",
        render: FiscalMatchPartCell,
    })
    registerValueKind("fiscalMatchType", {
        format: (v) => v ?? EMPTY,
        render: ({ value, align }) =>
            value ? <DataCell.Secondary align={align}>{value}</DataCell.Secondary> : <DataCell.Empty align={align} />,
    })
}

registerFiscalMatchValueKinds()

/** Constructor del campo: un campo `fiscalMatchPart` no existe sin su kind registrado (A1). */
export function fiscalMatchPart<T>(
    f: FieldBuilders<T>,
    accessor: Accessor<T, FiscalMatchPartValue>,
    input: FieldMeta,
): FieldDef<T, "fiscalMatchPart"> {
    return f.value("fiscalMatchPart", accessor, input)
}

/** Constructor del campo «Tipo» del cuadre. */
export function fiscalMatchType<T>(
    f: FieldBuilders<T>,
    accessor: Accessor<T, string | null>,
    input: FieldMeta,
): FieldDef<T, "fiscalMatchType"> {
    return f.value("fiscalMatchType", accessor, input)
}
