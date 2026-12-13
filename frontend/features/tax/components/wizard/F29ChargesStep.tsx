"use client"

import { useState } from "react"
import { Lock, Plus, Trash2 } from "lucide-react"

import { FormStack, LabeledInput, Section } from "@/components/shared"

const CHARGES = [
    { key: "ppm_amount", title: "PPM (Pagos Provisionales)" },
    { key: "withholding_tax", title: "Retención Honorarios (13.75%)" },
    { key: "second_category_tax", title: "Impuesto Único 2da Cat." },
    { key: "loan_retention", title: "Préstamo Solidario (3%)" },
    { key: "vat_correction_amount", title: "Reajuste Art. 31" },
] as const

export type F29ChargeKey = (typeof CHARGES)[number]["key"]

interface F29ChargesStepProps {
    values: Record<F29ChargeKey, number> & { vat_credit_carryforward: number }
    /** Declaración ya registrada: solo se muestran los cargos declarados. */
    readOnly: boolean
    onChange: (key: F29ChargeKey, value: number) => void
}

/**
 * Paso "Cargos manuales" del wizard F29: cada cargo es una sección que se agrega y se quita desde su
 * encabezado. El remanente viene del mes anterior y solo se informa.
 */
export function F29ChargesStep({ values, readOnly, onChange }: F29ChargesStepProps) {
    const [added, setAdded] = useState<ReadonlySet<F29ChargeKey>>(() => new Set())
    const isShown = (key: F29ChargeKey) => values[key] !== 0 || (!readOnly && added.has(key))
    const charges = readOnly ? CHARGES.filter((c) => isShown(c.key)) : CHARGES
    const carryforward = values.vat_credit_carryforward

    const add = (key: F29ChargeKey) => setAdded((prev) => new Set(prev).add(key))
    const remove = (key: F29ChargeKey) => {
        setAdded((prev) => {
            const next = new Set(prev)
            next.delete(key)
            return next
        })
        onChange(key, 0)
    }

    return (
        <FormStack>
            {readOnly && (
                <p className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Lock className="h-3.5 w-3.5" />
                    Declaración registrada: los cargos se muestran en modo lectura.
                </p>
            )}
            {carryforward !== 0 && (
                <FormStack>
                    <Section.Header as="h3" title="Remanente Mes Anterior" />
                    <LabeledInput aria-label="Remanente Mes Anterior" type="number" readOnly value={carryforward} containerClassName="opacity-60" />
                </FormStack>
            )}
            {charges.map(({ key, title }) => (
                <FormStack key={key}>
                    <Section.Header
                        as="h3"
                        title={title}
                        actions={readOnly ? undefined : isShown(key)
                            ? <Section.Action text="Quitar" icon={Trash2} onClick={() => remove(key)} />
                            : <Section.Action text="Agregar" icon={Plus} variant="outline" onClick={() => add(key)} />}
                    />
                    {isShown(key) && (
                        <LabeledInput
                            aria-label={title}
                            type="number"
                            readOnly={readOnly}
                            value={values[key]}
                            onChange={(e) => {
                                add(key)
                                onChange(key, Number(e.target.value))
                            }}
                        />
                    )}
                </FormStack>
            ))}
            {readOnly && charges.length === 0 && carryforward === 0 && (
                <p className="text-sm text-muted-foreground">Se declaró sin cargos manuales.</p>
            )}
        </FormStack>
    )
}
