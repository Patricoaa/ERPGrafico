"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Form, FormField } from "@/components/ui/form"
import { AccountSelector } from "@/components/selectors/AccountSelector"
import { Chip, LabeledInput, LabeledSelect, Section, FormStack } from "@/components/shared"
import { EntityDrawer, useRecordActions } from "@/features/_shared"
import { FormulaBuilder, useHrSettings } from "@/features/hr"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { frozenFieldsOf } from "@/lib/edit-policy"
import { showApiError } from "@/lib/errors"
import type { PayrollConcept } from "@/types/hr"
import { conceptSchema, type ConceptFormValues } from "./HRSettingsView.schema"
import { payrollConceptActions } from "./payrollConceptActions"
import { usePayrollConceptRecordActions } from "../hooks/usePayrollConceptRecordActions"

const CATEGORY_OPTIONS = [
    { value: "HABER_IMPONIBLE", label: "Haber Imponible" },
    { value: "HABER_NO_IMPONIBLE", label: "Haber No Imponible" },
    { value: "DESCUENTO_LEGAL_TRABAJADOR", label: "Desc. Legal (Cargo Trabajador)" },
    { value: "DESCUENTO_LEGAL_EMPLEADOR", label: "Desc. Legal (Cargo Empleador)" },
    { value: "OTRO_DESCUENTO", label: "Otro Descuento / Anticipo" },
]

const FORMULA_OPTIONS = [
    { value: "FIXED", label: "Monto Fijo (Manual)" },
    { value: "PERCENTAGE", label: "Porcentaje % (del Imponible)" },
    { value: "EMPLOYEE_SPECIFIC", label: "Ficha Empleado (Individual)" },
    { value: "FORMULA", label: "Fórmula Matemática" },
    { value: "CHILEAN_LAW", label: "Legal Chile (Automático)" },
]

const EMPTY: ConceptFormValues = { name: "", category: "HABER_IMPONIBLE", account: "", formula_type: "FIXED", formula: "", default_amount: "0" }

function accountTypeFor(category: ConceptFormValues["category"]) {
    if (category === "HABER_IMPONIBLE" || category === "HABER_NO_IMPONIBLE" || category === "DESCUENTO_LEGAL_EMPLEADOR") return "EXPENSE" as const
    if (category === "DESCUENTO_LEGAL_TRABAJADOR") return "LIABILITY" as const
    return undefined
}

const FIELDS = ["name", "category", "account", "formula_type", "formula", "default_amount"]

export interface PayrollConceptDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    concept: PayrollConcept | null
    /** The detail is still loading (ADR-0170): the form stays disabled. */
    recordPending?: boolean
    onSuccess?: () => void
}

/** Concepto de nómina (haber, descuento o aporte) y su cuenta contable — arquetipo catálogo (ADR-0170). */
export function PayrollConceptDrawer({ open, onOpenChange, concept, recordPending = false, onSuccess }: PayrollConceptDrawerProps) {
    const { createConcept, updateConcept } = useHrSettings()
    const frozen = frozenFieldsOf(concept ?? undefined)
    const form = useForm<ConceptFormValues>({ resolver: zodResolver(conceptSchema), defaultValues: EMPTY })

    useInitializeDrawerForm({
        form,
        open,
        initialData: concept,
        recordPending,
        mapData: (c) => ({
            name: c.name,
            category: c.category,
            account: c.account.toString(),
            formula_type: c.formula_type,
            formula: c.formula || "",
            default_amount: c.default_amount,
        }),
        defaultValues: () => EMPTY,
    })

    // Record actions: same definition, confirmation and permission as the row (ADR-0171).
    const recordActions = usePayrollConceptRecordActions({ onDeleted: () => { onOpenChange(false); onSuccess?.() } })
    const { forDrawer } = useRecordActions(payrollConceptActions, recordActions.ctx, "hr.payrollconcept")

    const category = form.watch("category")
    const formulaType = form.watch("formula_type")
    const saving = form.formState.isSubmitting

    const save = async (values: ConceptFormValues) => {
        try {
            const payload = { ...values, account: Number(values.account) }
            if (concept) await updateConcept(concept.id, payload)
            else await createConcept(payload)
            onOpenChange(false)
            onSuccess?.()
        } catch (e: unknown) {
            showApiError(e, "Error al guardar concepto")
        }
    }

    return (
        <>
            <EntityDrawer
                archetype="catalog"
                size="simple"
                label="hr.payrollconcept"
                record={concept}
                recordPending={recordPending}
                open={open}
                onOpenChange={onOpenChange}
                actions={forDrawer(concept)}
                form={{ id: "payroll-concept-form", pending: saving, fields: FIELDS }}
            >
                <Form {...form}>
                    <form id="payroll-concept-form" onSubmit={form.handleSubmit(save)}>
                        <Section title="General">
                            <FormStack>
                        <FormField control={form.control} name="name" render={({ field, fieldState }) => (
                            <LabeledInput label="Nombre Público" required error={fieldState.error?.message} {...field} />
                        )} />
                        <FormField control={form.control} name="category" render={({ field, fieldState }) => (
                            <LabeledSelect
                                label="Categoría Nómina"
                                disabled={frozen.has("category")}
                                value={field.value}
                                onChange={field.onChange}
                                error={fieldState.error?.message}
                                options={CATEGORY_OPTIONS}
                                placeholder="Seleccione categoría"
                            />
                        )} />
                        <FormField control={form.control} name="account" render={({ field }) => (
                            <AccountSelector label="Asignación Contable" value={field.value} onChange={field.onChange} accountType={accountTypeFor(category)} />
                        )} />
                        <FormField control={form.control} name="formula_type" render={({ field, fieldState }) => (
                            <LabeledSelect
                                label="Lógica de Cálculo"
                                value={field.value}
                                onChange={field.onChange}
                                error={fieldState.error?.message}
                                options={FORMULA_OPTIONS}
                                placeholder="Seleccione lógica"
                            />
                        )} />
                        {formulaType === "FORMULA" && (
                            <FormField control={form.control} name="formula" render={({ field, fieldState }) => (
                                <div className="bg-primary/5 p-3 rounded-md border border-dashed border-primary/20"><FormStack>
                                    <span className="flex items-center gap-2 text-4xs font-bold uppercase tracking-widest text-primary">
                                        Constructor de Fórmula
                                        <Chip size="xs">ADVANCED</Chip>
                                    </span>
                                    <LabeledInput label="Expresión" placeholder="BASE * 0.25" className="font-mono text-2xs" error={fieldState.error?.message} {...field} />
                                    <FormulaBuilder value={field.value || ""} onChange={field.onChange} />
                                </FormStack></div>
                            )} />
                        )}
                        {(formulaType === "FIXED" || formulaType === "PERCENTAGE") && (
                            <FormField control={form.control} name="default_amount" render={({ field, fieldState }) => (
                                <LabeledInput
                                    label={formulaType === "PERCENTAGE" ? "Factor Porcentual (%)" : "Monto Predeterminado ($)"}
                                    type="number"
                                    step="0.0001"
                                    className="font-mono"
                                    error={fieldState.error?.message}
                                    {...field}
                                />
                            )} />
                        )}
                            </FormStack>
                        </Section>
                    </form>
                </Form>
            </EntityDrawer>
            {recordActions.dialogs}
        </>
    )
}
