"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { FileText } from "lucide-react"
import { LabeledInput, LabeledSelect, PeriodValidationDateInput, FormStack } from "@/components/shared"
import { Form, FormField } from "@/components/ui/form"
import { EntityDrawer, relationsTab, useRecordActions } from "@/features/_shared"
import { DocumentRelationsTab, relationsTotal, useDocumentRelations } from "@/features/documents"
import { useEmployees } from "@/features/hr/hooks/useEmployees"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { showApiError } from "@/lib/errors"
import type { Absence, Employee } from "@/types/hr"
import { absenceActions } from "../absenceActions"
import { employeeSelectOptions } from "../employeeOptions"
import { useAbsenceMutations } from "../hooks/useAbsenceMutations"
import { useAbsenceRecordActions } from "../hooks/useAbsenceRecordActions"
import { absenceSchema, type AbsenceFormValues } from "./absenceDrawerSchema"

export { absenceSchema, type AbsenceFormValues } from "./absenceDrawerSchema"

const EMPTY: AbsenceFormValues = { employee: "", absence_type: "", start_date: "", end_date: "", days: 1, notes: "" }
const FIELDS = ["employee", "absence_type", "days", "start_date", "end_date", "notes"]

export interface AbsenceDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    absence: Absence | null
    employees?: Employee[]
    /** The detail is still loading (ADR-0170): the form stays disabled. */
    recordPending?: boolean
    onSaved?: () => void
}

/** Inasistencia de un empleado (ausentismo, licencia, permiso) — arquetipo catálogo (ADR-0170). */
export function AbsenceDrawer({ open, onOpenChange, absence, employees: employeesProp, recordPending = false, onSaved }: AbsenceDrawerProps) {
    const { employees: fetchedEmployees } = useEmployees()
    const employees = employeesProp ?? fetchedEmployees
    const employeeOptions = employeeSelectOptions(employees, absence)
    // Misma ventana que pide la pestaña → una sola petición compartida (ADR-0155).
    const { data: relations } = useDocumentRelations("hr.absence", absence?.id ?? null, { window: "recent" })
    const { saveAbsence, isSaving: saving } = useAbsenceMutations()

    const form = useForm<AbsenceFormValues>({ resolver: zodResolver(absenceSchema), defaultValues: EMPTY })
    useInitializeDrawerForm({
        form,
        open,
        initialData: absence,
        recordPending,
        mapData: (data) => ({
            employee: data.employee.toString(),
            absence_type: data.absence_type,
            start_date: data.start_date,
            end_date: data.end_date,
            days: Number(data.days),
            notes: data.notes || "",
        }),
        defaultValues: () => EMPTY,
    })

    // Record actions: same definition, confirmation and permission as the row (ADR-0171).
    const recordActions = useAbsenceRecordActions({ onDeleted: () => { onOpenChange(false); onSaved?.() } })
    const { forDrawer } = useRecordActions(absenceActions, recordActions.ctx, "hr.absence")

    const onSubmit = async (data: AbsenceFormValues) => {
        try {
            const payload: Partial<Absence> = { ...data, absence_type: data.absence_type || undefined, employee: parseInt(data.employee) }
            await saveAbsence({ id: absence?.id ?? null, payload })
            form.reset()
            onOpenChange(false)
            onSaved?.()
        } catch (e: unknown) {
            showApiError(e, "Error al guardar ausencia")
        }
    }

    const formNode = (
        <Form {...form}>
            <form id="absence-form" onSubmit={form.handleSubmit(onSubmit)}>
                <FormStack level="sections">
                            <FormField control={form.control} name="employee" render={({ field, fieldState }) => (
                                <LabeledSelect
                                    label="Empleado"
                                    required
                                    value={field.value}
                                    onChange={field.onChange}
                                    error={fieldState.error?.message}
                                    options={employeeOptions}
                                />
                            )} />
                            <FormField control={form.control} name="absence_type" render={({ field, fieldState }) => (
                                <LabeledSelect
                                    label="Tipo de Inasistencia"
                                    required
                                    value={field.value}
                                    onChange={field.onChange}
                                    error={fieldState.error?.message}
                                    options={[
                                        { value: "AUSENTISMO", label: "Ausentismo Injustificado" },
                                        { value: "LICENCIA", label: "Licencia Médica" },
                                        { value: "PERMISO_SIN_GOCE", label: "Permiso sin Goce de Sueldo" },
                                        { value: "AUSENCIA_HORAS", label: "Ausencia de Horas" }
                                    ]}
                                />
                            )} />
                            <FormField control={form.control} name="days" render={({ field, fieldState }) => (
                                <LabeledInput
                                    label="Días Totales"
                                    required
                                    type="number"
                                    step="0.5"
                                    min="0"
                                    hint="Para ausencia de horas, calcule su equivalente en días (ej. 0.5)."
                                    error={fieldState.error?.message}
                                    {...field}
                                    onChange={e => field.onChange(parseFloat(e.target.value) || 0)}
                                />
                            )} />
                            <FormField control={form.control} name="start_date" render={({ field, fieldState }) => (
                                <PeriodValidationDateInput
                                    label="Fecha Inicio"
                                    required
                                    date={field.value ? new Date(field.value + 'T12:00:00') : undefined}
                                    onDateChange={(d) => {
                                        if (!d) {
                                            field.onChange("")
                                            return
                                        }
                                        field.onChange(d.toISOString().split('T')[0])
                                    }}
                                    error={fieldState.error?.message}
                                    validationType="accounting"
                                />
                            )} />
                            <FormField control={form.control} name="end_date" render={({ field, fieldState }) => (
                                <PeriodValidationDateInput
                                    label="Fecha Fin"
                                    required
                                    date={field.value ? new Date(field.value + 'T12:00:00') : undefined}
                                    onDateChange={(d) => {
                                        if (!d) {
                                            field.onChange("")
                                            return
                                        }
                                        field.onChange(d.toISOString().split('T')[0])
                                    }}
                                    error={fieldState.error?.message}
                                    validationType="accounting"
                                />
                            )} />
                            <FormField control={form.control} name="notes" render={({ field, fieldState }) => (
                                <LabeledInput
                                    label="Notas Adicionales"
                                    error={fieldState.error?.message}
                                    {...field}
                                />
                            )} />
                </FormStack>
            </form>
        </Form>
    )

    return (
        <>
            <EntityDrawer
                archetype="catalog"
                size="medium"
                label="hr.absence"
                record={absence}
                recordPending={recordPending}
                open={open}
                onOpenChange={onOpenChange}
                actions={forDrawer(absence)}
                form={{ id: "absence-form", pending: saving, fields: FIELDS }}
            >
                {absence ? (
                    <EntityDrawer.Tabs
                        tabs={[
                            // forceMount: the footer submits `absence-form` from any tab.
                            { value: "details", label: "Datos", icon: FileText, form: true, forceMount: true, className: "space-y-6", content: formNode },
                            {
                                ...relationsTab("hr.absence", absence.id),
                                badge: relationsTotal(relations),
                                content: <DocumentRelationsTab label="hr.absence" id={absence.id} sectionActions={{}} rowActions={() => []} />,
                            },
                        ]}
                    />
                ) : formNode}
            </EntityDrawer>
            {recordActions.dialogs}
        </>
    )
}
