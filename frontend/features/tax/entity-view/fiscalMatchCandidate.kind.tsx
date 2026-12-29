"use client"

import { registerValueKind, type Accessor, type FieldBuilders, type FieldDef, type FieldMeta } from "@/components/entity-view"
import { Chip, DataCell } from "@/components/shared"
import type { FiscalMatchWarning } from "../types/fiscalMatch"

/** Una candidata de la mesa del cuadre: qué registro es, de quién y qué advertir antes de elegirla. */
export interface FiscalMatchCandidateValue {
    label: string
    detail: string
    warnings: readonly FiscalMatchWarning[]
}

/**
 * Extensión de la feature (ADR-0087 §3, ADR-0264): las advertencias deciden la elección y van como chips
 * bajo el registro; `stack` solo lleva texto. Solo la usa `fiscalMatchCandidate.entity.ts`.
 */
declare module "@/components/entity-view/core/value-kinds" {
    interface ValueKinds {
        fiscalMatchCandidate: { value: FiscalMatchCandidateValue; options: Record<never, never> }
    }
}

let registered = false

/** Idempotente; se ejecuta al evaluarse el módulo (la única vía al constructor). */
export function registerFiscalMatchCandidateKind(): void {
    if (registered) return
    registered = true
    registerValueKind("fiscalMatchCandidate", {
        format: (v) => [v.label, v.detail, ...v.warnings.map((w) => w.label)].filter(Boolean).join(" · "),
        sortValue: (v) => v.label,
        shrink: true,
        render: ({ value, align }) => (
            <div className="flex min-w-0 flex-col gap-0.5">
                <DataCell.Text weight="semibold" align={align}><span className="min-w-0 truncate" title={value.label}>{value.label}</span></DataCell.Text>
                {value.detail && (
                    <DataCell.Secondary size="2xs" weight="normal" align={align}><span className="min-w-0 truncate" title={value.detail}>{value.detail}</span></DataCell.Secondary>
                )}
                {value.warnings.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                        {value.warnings.map((w) => <Chip key={w.code} size="xs" intent={w.blocking ? "destructive" : "warning"}>{w.label}</Chip>)}
                    </div>
                )}
            </div>
        ),
    })
}

registerFiscalMatchCandidateKind()

/** Constructor del campo: no existe sin su kind registrado. */
export function fiscalMatchCandidate<T>(
    f: FieldBuilders<T>,
    accessor: Accessor<T, FiscalMatchCandidateValue>,
    input: FieldMeta,
): FieldDef<T, "fiscalMatchCandidate"> {
    return f.value("fiscalMatchCandidate", accessor, input)
}
