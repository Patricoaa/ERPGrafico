"use client"

import { useState, useEffect, useId } from "react"
import { showApiError } from "@/lib/errors"
import { useForm } from "react-hook-form"
import { useGuardedOpenChange } from "@/hooks/useGuardedOpenChange"
import { useDirtyGuard } from "@/hooks/useDirtyGuard"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { getEmployees } from '@/features/hr/api/hrApi'
import { usePayrollMutations } from '../hooks/usePayrollMutations'
import type { Employee, Payroll } from "@/types/hr"

import { Form, FormField } from "@/components/ui/form"
import { EntityDrawer } from "@/features/_shared"
import { LabeledInput, LabeledSelect, SkeletonShell, Section, FormStack } from "@/components/shared"
import { useServerDate } from "@/hooks/useServerDate"
import { businessTodayDate } from "@/lib/business-date"

const MONTHS = [
    { value: 1, label: "Enero" }, { value: 2, label: "Febrero" },
    { value: 3, label: "Marzo" }, { value: 4, label: "Abril" },
    { value: 5, label: "Mayo" }, { value: 6, label: "Junio" },
    { value: 7, label: "Julio" }, { value: 8, label: "Agosto" },
    { value: 9, label: "Septiembre" }, { value: 10, label: "Octubre" },
    { value: 11, label: "Noviembre" }, { value: 12, label: "Diciembre" },
]

const createPayrollSchema = z.object({
    employee: z.string().min(1, "Empleado requerido"),
    period_year: z.string().min(1),
    period_month: z.string().min(1),
    notes: z.string().optional(),
})

export type CreatePayrollValues = z.infer<typeof createPayrollSchema>

export interface CreatePayrollDrawerProps {
    open: boolean
    onOpenChange: (o: boolean) => void
    onSaved: (id: number) => void
    trigger?: React.ReactNode
}

export function CreatePayrollDrawer({ open, onOpenChange, onSaved }: CreatePayrollDrawerProps) {
    const { savePayroll, isSaving: saving } = usePayrollMutations()
    const formId = useId()
    const [employees, setEmployees] = useState<Employee[]>([])
    const [isFetchingEmployees, setIsFetchingEmployees] = useState(false)

    useEffect(() => {
        if (open) {
            requestAnimationFrame(() => {
                setIsFetchingEmployees(true)
                getEmployees()
                    .then(setEmployees)
                    .catch((e) => showApiError(e, "Error al cargar empleados"))
                    .finally(() => setIsFetchingEmployees(false))
            })
        }
    }, [open])

    const isFetchingInitialData = open && isFetchingEmployees

    const { year: serverYear, month: serverMonth } = useServerDate()
    const currentYear = serverYear ?? businessTodayDate().getFullYear()
    const currentMonth = serverMonth ?? businessTodayDate().getMonth() + 1

    const guardedOpenChange = useGuardedOpenChange(onOpenChange)
    const form = useForm<CreatePayrollValues>({
        resolver: zodResolver(createPayrollSchema),
        defaultValues: {
            employee: "",
            period_year: String(currentYear),
            period_month: String(currentMonth),
            notes: "",
        }
    })
    useDirtyGuard({ form, open, name: "Nueva liquidación" })
    // Un formulario cerrado vuelve a limpio: si no, reabrirlo mostraría (y la guarda reclamaría) datos viejos.
    useEffect(() => { if (!open) form.reset() }, [open, form])

    const onSubmit = async (data: CreatePayrollValues) => {
        try {
            const created = await savePayroll({
                payload: {
                    employee: parseInt(data.employee),
                    period_year: parseInt(data.period_year),
                    period_month: parseInt(data.period_month),
                    notes: data.notes || "",
                } as unknown as Partial<Payroll>
            })
            form.reset()
            onOpenChange(false)
            onSaved(created.id)
        } catch (e: unknown) {
            showApiError(e, "Error al crear liquidación")
        }
    }

    return (
        <EntityDrawer
            archetype="catalog"
            label="hr.payroll"
            size="medium"
            open={open}
            onOpenChange={guardedOpenChange}
            form={{ id: formId, pending: saving, submitLabel: "Crear Liquidación" }}
            identityOptions={{ overrideTitle: "Nueva Liquidación", overrideSubtitle: "RRHH • Emisión Mensual" }}
        >
            <>
                <SkeletonShell isLoading={isFetchingInitialData} ariaLabel="Cargando formulario de liquidación">
                <Form {...form}>
                    <form
                        id={formId}
                        onSubmit={form.handleSubmit(onSubmit)}>
<FormStack>
<Section.Header title="Liquidación" />
                        <FormField control={form.control} name="employee" render={({ field, fieldState }) => (
                            <LabeledSelect
                                label="Empleado"
                                required
                                value={field.value}
                                onChange={field.onChange}
                                error={fieldState.error?.message}
                                options={employees.map(e => ({
                                    value: String(e.id),
                                    label: `${e.contact_detail?.name} — ${e.contact_detail?.tax_id}`
                                }))}
                            />
                        )} />

                        <FormField control={form.control} name="period_year" render={({ field, fieldState }) => (
                            <LabeledSelect
                                label="Año"
                                required
                                value={field.value}
                                onChange={field.onChange}
                                error={fieldState.error?.message}
                                options={[currentYear - 1, currentYear, currentYear + 1].map(y => ({
                                    value: String(y),
                                    label: String(y)
                                }))}
                            />
                        )} />
                        <FormField control={form.control} name="period_month" render={({ field, fieldState }) => (
                            <LabeledSelect
                                label="Mes"
                                required
                                value={field.value}
                                onChange={field.onChange}
                                error={fieldState.error?.message}
                                options={MONTHS.map(m => ({
                                    value: String(m.value),
                                    label: m.label
                                }))}
                            />
                        )} />

                        <FormField control={form.control} name="notes" render={({ field, fieldState }) => (
                            <LabeledInput
                                label="Notas (Opcional)"
                                error={fieldState.error?.message}
                                {...field}
                            />
                        )} />
                    </FormStack>
</form>
                </Form>
                </SkeletonShell>
            </>
        </EntityDrawer>
    )
}
