"use client"

import { useId, useState } from "react"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { useEmployeeFormDeps } from "../hooks/useEmployees"
import { toast } from "sonner"
import { showApiError } from "@/lib/errors"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { useEmployeeMutations } from '../hooks/useEmployeeMutations'
import type { Employee, EmployeeConceptAmount } from "@/types/hr"
import { fadeInClass, FormStack, FormGrid } from "@/components/shared"
import { UserCog, CalendarCheck2, Plus, ShieldCheck, HandCoins } from "lucide-react"
import { useGlobalModals } from "@/components/providers"
import { useEmployeeMovementHistory } from "../hooks/useEmployeeMovementHistory"
import { EmployeeMovementsHistory } from "./EmployeeMovementsHistory"
import { useDocumentRelations, relationsTotal } from "@/features/documents"

import {
    Form, FormField
} from "@/components/ui/form"
import { Switch } from "@/components/ui/switch"
import { cn, toDateOnlyISO } from "@/lib/utils"
import { AdvancedContactSelector } from "@/components/selectors/AdvancedContactSelector"
import { LabeledInput, LabeledSelect, DatePicker, LabeledContainer, Section } from "@/components/shared"
import { useServerDate } from "@/hooks/useServerDate"
import { EntityDrawer, relationsTab, useRecordActions } from "@/features/_shared"
import { employeeActions } from "../employeeActions"
import { useEmployeeRecordActions } from "../hooks/useEmployeeRecordActions"

export const employeeSchema = z.object({
    contact: z.string().min(1, "Contacto requerido"),
    position: z.string().optional(),
    department: z.string().optional(),
    start_date: z.string().optional(),
    base_salary: z.string().min(1, "Sueldo base requerido"),
    contract_type: z.enum(["INDEFINIDO", "PLAZO_FIJO"]).or(z.literal("")).refine((v): boolean => v !== "", "Selecciona un tipo de contrato"),
    afp: z.string().min(1, "Institución Previsional requerida"),
    salud_type: z.enum(["FONASA", "ISAPRE"]).or(z.literal("")).refine((v): boolean => v !== "", "Selecciona un sistema de salud"),
    isapre_amount_uf: z.string(),
    jornada_type: z.enum(["ORDINARIA_22", "PARCIAL_40BIS", "EXENTA_22", "EXTRAORDINARIA_30"]).or(z.literal("")).refine((v): boolean => v !== "", "Selecciona un régimen de trabajo"),
    jornada_hours: z.string(),
    trabajo_pesado: z.boolean(),
    trabajo_agricola: z.boolean(),
    gratificacion: z.boolean(),
    dias_pactados: z.number().min(1).max(31),
    asignacion_familiar: z.enum(["A", "B", "C", "D"]).or(z.literal("")).refine((v): boolean => v !== "", "Selecciona un tramo de asignación familiar"),
    cargas_familiares: z.number().min(0),
    concept_amounts: z.record(z.string(), z.string()).optional(),
})

export type EmployeeFormValues = z.infer<typeof employeeSchema>

const JORNADA_TYPES = ["ORDINARIA_22", "PARCIAL_40BIS", "EXENTA_22", "EXTRAORDINARIA_30"] as const
const ASIGNACION_FAMILIAR_TRAMOS = ["A", "B", "C", "D"] as const

/**
 * Narrow a raw API value to one of the allowed options.
 * Returns "" when the value is absent or unknown, so the field shows the
 * "Seleccionar..." placeholder instead of a pre-selected/invalid option.
 */
const narrowChoice = <T extends string>(value: string | null | undefined, allowed: readonly T[]): T | "" =>
    (allowed as readonly string[]).includes(value ?? "") ? (value as T) : ""

export interface EmployeeDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    /** Absent → create. */
    employee: Employee | null
    /** The detail (with `edit_lock`) is still loading (ADR-0170): the form stays disabled. */
    recordPending?: boolean
    onSaved: () => void
}

const parseLocalDate = (dateStr?: string) => {
    if (!dateStr) return undefined
    const parts = dateStr.split("-")
    if (parts.length !== 3) return undefined
    const [year, month, day] = parts.map(Number)
    return new Date(year, month - 1, day)
}

const EMPLOYEE_FORM_FIELDS = ["contact", "position", "department", "start_date", "base_salary", "contract_type", "afp", "salud_type", "jornada_type", "asignacion_familiar"]

/** Ficha de personal: contratación, jornada, haberes, movimientos y relaciones — arquetipo maestro (ADR-0170). */
export function EmployeeDrawer({ open, onOpenChange, employee, recordPending = false, onSaved }: EmployeeDrawerProps) {
    const { saveEmployee, isSaving: saving } = useEmployeeMutations()
    // Unique per instance: the page keeps a closed creation drawer mounted next to the record's one.
    const formId = useId()

    const { dateString } = useServerDate()

    const [activeTab, setActiveTab] = useState("contratacion")
    // Misma ventana que pide la pestaña → una sola petición compartida (ADR-0155).
    const { data: relations } = useDocumentRelations("hr.employee", employee?.id ?? null, { window: "recent" })
    const { movements } = useEmployeeMovementHistory(employee?.id ?? null)
    const { openEntity } = useGlobalModals()
    // Record actions: same definition, confirmation and permission as the row (ADR-0171).
    const recordActions = useEmployeeRecordActions()
    const { forDrawer } = useRecordActions(employeeActions, recordActions.ctx, "hr.employee")
    const pendingMovements = movements.filter((mv) => Number(mv.balance) > 0).length

    const form = useForm<EmployeeFormValues>({
        resolver: zodResolver(employeeSchema),
        defaultValues: {
            contact: "",
            position: "",
            department: "",
            start_date: "",
            base_salary: "0",
            contract_type: "",
            afp: "",
            salud_type: "",
            isapre_amount_uf: "0",
            jornada_type: "",
            jornada_hours: "44.0",
            trabajo_pesado: false,
            trabajo_agricola: false,
            gratificacion: true,
            dias_pactados: 30,
            asignacion_familiar: "",
            cargas_familiares: 0,
            concept_amounts: {},
        }
    })

    const { employeeFormDeps: hrData, isLoading: depsLoading } = useEmployeeFormDeps(open)

    const isFetchingInitialData = open && depsLoading

    const afps = hrData?.afps || []
    const availableConcepts = hrData?.concepts || []

    useInitializeDrawerForm({
        form,
        open,
        initialData: employee,
        recordPending,
        defaultValues: () => ({
            contact: "",
            position: "",
            department: "",
            start_date: dateString,
            base_salary: "0",
            contract_type: "" as const,
            afp: "",
            salud_type: "" as const,
            isapre_amount_uf: "0",
            jornada_type: "" as const,
            jornada_hours: "44.0",
            trabajo_pesado: false,
            trabajo_agricola: false,
            gratificacion: true,
            dias_pactados: 30,
            asignacion_familiar: "" as const,
            cargas_familiares: 0,
            concept_amounts: {},
        }),
        mapData: (emp) => ({
            contact: String(emp.contact),
            position: emp.position || "",
            department: emp.department || "",
            start_date: (emp.start_date || "").split("T")[0] || "",
            base_salary: String(emp.base_salary),
            contract_type: emp.contract_type,
            afp: emp.afp ? String(emp.afp) : "",
            salud_type: emp.salud_type,
            isapre_amount_uf: String(emp.isapre_amount_uf || "0"),
            jornada_type: narrowChoice(emp.jornada_type, JORNADA_TYPES),
            jornada_hours: String(emp.jornada_hours || "44.0"),
            trabajo_pesado: !!emp.trabajo_pesado,
            trabajo_agricola: !!emp.trabajo_agricola,
            gratificacion: !!emp.gratificacion,
            dias_pactados: emp.dias_pactados || 30,
            asignacion_familiar: narrowChoice(emp.asignacion_familiar, ASIGNACION_FAMILIAR_TRAMOS),
            cargas_familiares: emp.cargas_familiares || 0,
            concept_amounts: (emp.concept_amounts || []).reduce((acc: Record<string, string>, curr: EmployeeConceptAmount) => {
                acc[String(curr.concept)] = String(curr.amount)
                return acc
            }, {}) || {},
        })
    })

    const onSubmit = async (data: EmployeeFormValues) => {
        try {
            const conceptAmountsList = Object.entries(data.concept_amounts || {}).map(([conceptId, amount]) => ({
                concept: parseInt(conceptId),
                amount: amount
            })).filter(ca => ca.amount !== "" && ca.amount !== null)

            const payload = {
                ...data,
                contact: parseInt(data.contact),
                afp: data.afp ? parseInt(data.afp) : null,
                base_salary: parseFloat(String(data.base_salary)) || 0,
                isapre_amount_uf: parseFloat(String(data.isapre_amount_uf)) || 0,
                jornada_hours: parseFloat(String(data.jornada_hours)) || 0,
                concept_amounts: conceptAmountsList
            }
            await saveEmployee({
                id: employee?.id ?? null,
                payload: payload as unknown as Partial<Employee>
            })
            form.reset()
            onOpenChange(false)
            onSaved()
        } catch (e: unknown) {
            showApiError(e, "Error al guardar empleado")
        }
    }

    const getTabsWithErrors = () => {
        const errors = form.formState.errors
        const tabErrors: { [key: string]: boolean } = {}

        const contratacionFields: (keyof EmployeeFormValues)[] = ['contact', 'position', 'department', 'start_date', 'base_salary', 'contract_type']
        contratacionFields.forEach(field => {
            if (errors[field]) tabErrors['contratacion'] = true
        })

        const jornadaFields: (keyof EmployeeFormValues)[] = ['afp', 'salud_type', 'isapre_amount_uf', 'jornada_type', 'jornada_hours', 'trabajo_pesado', 'trabajo_agricola', 'gratificacion', 'dias_pactados', 'asignacion_familiar', 'cargas_familiares']
        jornadaFields.forEach(field => {
            if (errors[field]) tabErrors['jornada'] = true
        })

        if (errors['concept_amounts']) tabErrors['haberes'] = true

        return tabErrors
    }

    const tabErrors = getTabsWithErrors()

    const onSubmitError = () => {
        const tabsWithErrors = getTabsWithErrors()
        const firstErrorTab = Object.keys(tabsWithErrors).find(k => tabsWithErrors[k])
        if (firstErrorTab) {
            setActiveTab(firstErrorTab)
            toast.error("Por favor, revise los campos marcados con error")
        }
    }



    const watchSalud = form.watch("salud_type")

    const renderTabs = () => (
                <EntityDrawer.Tabs
                    activeTab={activeTab}
                    onTabChange={setActiveTab}
                    tabs={[

                                        {
                                            value: "contratacion",
                                            form: true,
                                            forceMount: true,
                                            label: "Contratación",
                                            icon: UserCog,
                                            hasErrors: !!tabErrors['contratacion'],
                                                                                        content: (
                                                <FormStack level="sections">
                                                    <FormGrid>
                                                        <FormGrid.Item span={4}>
                                                            <FormField
                                                                control={form.control} name="contact"
                                                                render={({ field, fieldState }) => (
                                                                    <AdvancedContactSelector
                                                                        label="Contacto"
                                                                        required
                                                                        value={field.value || null}
                                                                        onChange={(val) => field.onChange(val || "")}
                                                                        error={fieldState.error?.message}
                                                                    />
                                                                )}
                                                            />
                                                        </FormGrid.Item>
                                                        <FormGrid.Item span={2}>
                                                            <FormField control={form.control} name="position" render={({ field, fieldState }) => (
                                                                <LabeledInput
                                                                    label="Cargo (opcional)"
                                                                    error={fieldState.error?.message}
                                                                    {...field}
                                                                />
                                                            )} />
                                                        </FormGrid.Item>
                                                        <FormGrid.Item span={2}>
                                                            <FormField control={form.control} name="department" render={({ field, fieldState }) => (
                                                                <LabeledInput
                                                                    label="Departamento (opcional)"
                                                                    error={fieldState.error?.message}
                                                                    {...field}
                                                                />
                                                            )} />
                                                        </FormGrid.Item>
                                                        <FormGrid.Item span={2}>
                                                            <FormField control={form.control} name="base_salary" render={({ field, fieldState }) => (
                                                                <LabeledInput
                                                                    label="Sueldo Base ($)"
                                                                    required
                                                                    type="number"
                                                                    min="0"
                                                                    error={fieldState.error?.message}
                                                                    {...field}
                                                                />
                                                            )} />
                                                        </FormGrid.Item>
                                                        <FormGrid.Item span={2}>
                                                            <FormField control={form.control} name="contract_type" render={({ field, fieldState }) => (
                                                                <LabeledSelect
                                                                    label="Tipo de Contrato"
                                                                    required
                                                                    value={field.value}
                                                                    onChange={field.onChange}
                                                                    error={fieldState.error?.message}
                                                                    options={[
                                                                        { value: "INDEFINIDO", label: "Indefinido" },
                                                                        { value: "PLAZO_FIJO", label: "Plazo Fijo / Obra" }
                                                                    ]}
                                                                />
                                                            )} />
                                                        </FormGrid.Item>
                                                        <FormGrid.Item span={2}>
                                                            <FormField control={form.control} name="start_date" render={({ field, fieldState }) => (
                                                                <LabeledContainer
                                                                    label="Fecha Ingreso (opcional)"
                                                                    error={fieldState.error?.message}
                                                                >
                                                                    <DatePicker
                                                                        date={field.value ? parseLocalDate(field.value) : undefined}
                                                                        onDateChange={(d: Date | undefined) => {
                                                                            if (!d) {
                                                                                field.onChange("")
                                                                                return
                                                                            }
                                                                            field.onChange(toDateOnlyISO(d))
                                                                        }}
                                                                        className="w-full border-none bg-transparent hover:bg-transparent shadow-none"
                                                                    />
                                                                </LabeledContainer>
                                                            )} />
                                                        </FormGrid.Item>
                                                    </FormGrid>
                                                </FormStack>
                                            ),
                                        },
                                        {
                                            value: "jornada",
                                            form: true,
                                            forceMount: true,
                                            label: "Jornada y Previsión",
                                            icon: CalendarCheck2,
                                            hasErrors: !!tabErrors['jornada'],
                                            content: (
                                                <FormStack level="sections">
                                                    <FormStack>
                                                        <Section.Header title="Detalles de Jornada" icon={CalendarCheck2} />
                                                        <FormGrid>
                                                            <FormGrid.Item span={2}>
                                                                <FormField control={form.control} name="jornada_type" render={({ field, fieldState }) => (
                                                                    <LabeledSelect
                                                                        label="Régimen de Trabajo"
                                                                        required
                                                                        value={field.value}
                                                                        onChange={field.onChange}
                                                                        error={fieldState.error?.message}
                                                                        options={[
                                                                            { value: "ORDINARIA_22", label: "Ordinaria Art. 22" },
                                                                            { value: "PARCIAL_40BIS", label: "Parcial Art 40 BIS" },
                                                                            { value: "EXENTA_22", label: "Exenta Art. 22" },
                                                                            { value: "EXTRAORDINARIA_30", label: "Extraordinaria Art. 30" }
                                                                        ]}
                                                                    />
                                                                )} />
                                                            </FormGrid.Item>
                                                            <FormGrid.Item span={1}>
                                                                <FormField control={form.control} name="dias_pactados" render={({ field, fieldState }) => (
                                                                    <LabeledInput
                                                                        label="Días Mensuales"
                                                                        required
                                                                        type="number"
                                                                        min="1"
                                                                        max="31"
                                                                        error={fieldState.error?.message}
                                                                        {...field}
                                                                        onChange={e => field.onChange(parseInt(e.target.value) || 0)}
                                                                        className="h-6"
                                                                    />
                                                                )} />
                                                            </FormGrid.Item>
                                                            <FormGrid.Item span={1}>
                                                                <FormField control={form.control} name="jornada_hours" render={({ field, fieldState }) => (
                                                                    <LabeledInput
                                                                        label="Horas / Sem"
                                                                        required
                                                                        type="number"
                                                                        step="0.5"
                                                                        error={fieldState.error?.message}
                                                                        {...field}
                                                                        className="h-6"
                                                                    />
                                                                )} />
                                                            </FormGrid.Item>

                                                            <FormGrid.Item><div className="grid grid-cols-1 @sm:grid-cols-3 gap-form-field">
                                                                {[
                                                                    { name: "gratificacion", label: "Gratificación Legal" },
                                                                    { name: "trabajo_pesado", label: "Trabajo Pesado" },
                                                                    { name: "trabajo_agricola", label: "Trabajo Agrícola" }
                                                                ].map((sw) => (
                                                                    <FormField key={sw.name} control={form.control} name={sw.name as 'gratificacion' | 'trabajo_pesado' | 'trabajo_agricola'} render={({ field }) => (
                                                                        <div className={cn(
                                                                            "flex items-center justify-between p-3.5 rounded-md border transition-all",
                                                                            field.value ? "bg-primary/5 border-primary/20" : "bg-background border-dashed"
                                                                        )}>
                                                                            <label className="text-xs font-medium text-muted-foreground">{sw.label}</label>
                                                                            <Switch checked={field.value} onCheckedChange={field.onChange} />
                                                                        </div>
                                                                    )} />
                                                                ))}
                                                            </div></FormGrid.Item>
                                                        </FormGrid>
                                                    </FormStack>

                                                    <div className="pt-6 border-t border-dashed">
                                                        <FormStack>
                                                        <Section.Header title="Previsión y Salud" icon={ShieldCheck} />
                                                        <FormGrid>
                                                            <FormGrid.Item span={2}>
                                                                <FormField control={form.control} name="afp" render={({ field, fieldState }) => (
                                                                    <LabeledSelect
                                                                        label="Institución Previsional (AFP)"
                                                                        required
                                                                        value={field.value || ""}
                                                                        onChange={field.onChange}
                                                                        error={fieldState.error?.message}
                                                                        options={afps.map(afp => ({
                                                                            value: afp.id.toString(),
                                                                            label: `${afp.name} (${afp.percentage}%)`
                                                                        }))}
                                                                    />
                                                                )} />
                                                            </FormGrid.Item>
                                                            <FormGrid.Item span={2}>
                                                                <FormField control={form.control} name="salud_type" render={({ field, fieldState }) => (
                                                                    <LabeledSelect
                                                                        label="Sistema de Salud"
                                                                        required
                                                                        value={field.value}
                                                                        onChange={field.onChange}
                                                                        error={fieldState.error?.message}
                                                                        options={[
                                                                            { value: "FONASA", label: "Fonasa (7%)" },
                                                                            { value: "ISAPRE", label: "Isapre (Pactado)" }
                                                                        ]}
                                                                    />
                                                                )} />
                                                            </FormGrid.Item>

                                                            <FormGrid.Item>{watchSalud === "ISAPRE" && (
                                                                <div className={fadeInClass({ from: "top", fade: false, duration: 300 })}>
                                                                    <FormField control={form.control} name="isapre_amount_uf" render={({ field, fieldState }) => (
                                                                        <LabeledInput
                                                                            label="Monto Pactado (UF)"
                                                                            required
                                                                            type="number"
                                                                            step="0.0001"
                                                                            hint="Se descontará el mayor entre el 7% y este monto."
                                                                            error={fieldState.error?.message}
                                                                            {...field}
                                                                            className="font-mono h-6"
                                                                        />
                                                                    )} />
                                                                </div>
                                                            )}</FormGrid.Item>

                                                            <FormGrid.Item span={2}>
                                                                <FormField control={form.control} name="asignacion_familiar" render={({ field, fieldState }) => (
                                                                    <LabeledSelect
                                                                        label="Tramo Asignación Familiar"
                                                                        required
                                                                        value={field.value}
                                                                        onChange={field.onChange}
                                                                        error={fieldState.error?.message}
                                                                        options={[
                                                                            { value: "A", label: "Tramo A" },
                                                                            { value: "B", label: "Tramo B" },
                                                                            { value: "C", label: "Tramo C" },
                                                                            { value: "D", label: "Tramo D" }
                                                                        ]}
                                                                    />
                                                                )} />
                                                            </FormGrid.Item>
                                                            <FormGrid.Item span={2}>
                                                                <FormField control={form.control} name="cargas_familiares" render={({ field, fieldState }) => (
                                                                    <LabeledInput
                                                                        label="Número de Cargas"
                                                                        required
                                                                        type="number"
                                                                        min="0"
                                                                        error={fieldState.error?.message}
                                                                        {...field}
                                                                        onChange={e => field.onChange(parseInt(e.target.value) || 0)}
                                                                        className="h-6"
                                                                    />
                                                                )} />
                                                            </FormGrid.Item>
                                                        </FormGrid>
                                                        </FormStack>
                                                    </div>
                                                </FormStack>
                                            ),
                                        },
                                        {
                                            value: "haberes",
                                            form: true,
                                            forceMount: true,
                                            label: "Haberes Específicos",
                                            icon: Plus,
                                            hasErrors: !!tabErrors['haberes'],
                                                                                        content: (
                                                <FormStack level="sections">
                                                    {availableConcepts.length > 0 ? (
                                                        <FormGrid>
                                                            {availableConcepts.map(concept => (
                                                                <FormGrid.Item key={concept.id} span={1}>
                                                                    <LabeledInput
                                                                        label={concept.name}
                                                                        type="number"
                                                                        step="1"
                                                                        placeholder="0"
                                                                        value={(form.watch("concept_amounts")?.[concept.id]) || ""}
                                                                        onChange={(e) => {
                                                                            const current = form.getValues("concept_amounts") || {}
                                                                            form.setValue("concept_amounts", { ...current, [concept.id]: e.target.value }, { shouldDirty: true })
                                                                        }}
                                                                        className="font-mono h-6"
                                                                    />
                                                                </FormGrid.Item>
                                                            ))}
                                                        </FormGrid>
                                                    ) : (
                                                        <div className="py-20 border-4 border-dashed rounded-md flex flex-col items-center justify-center text-center px-10 bg-muted/5">
                                                            <Plus className="h-10 w-10 text-muted-foreground/20 mb-4" />
                                                            <h4 className="font-black uppercase tracking-widest text-muted-foreground/80 text-xs">Sin Conceptos Definidos</h4>
                                                            <p className="text-3xs text-muted-foreground/50 max-w-xs mt-2 font-medium leading-relaxed italic">
                                                                No existen haberes específicos pactados para este perfil de empleado.
                                                            </p>
                                                        </div>
                                                    )}
                                                </FormStack>
                                            ),
                                        },
                        ...(employee?.id ? [{
                            value: "movements",
                            label: "Movimientos",
                            icon: HandCoins,
                            badge: pendingMovements || undefined,
                            content: <EmployeeMovementsHistory employeeId={employee.id} onOpen={(mv) => openEntity("hr.employeemovement", mv.id, mv)} />,
                        }, { ...relationsTab("hr.employee", employee.id), badge: relationsTotal(relations) }] : []),
                    ]}
                />
    )

    return (
        <Form {...form}>
            <EntityDrawer
                archetype="master"
                label="hr.employee"
                size="master"
                record={employee}
                recordPending={recordPending}
                open={open}
                onOpenChange={onOpenChange}
                actions={recordPending ? [] : forDrawer(employee)}
                isLoading={isFetchingInitialData}
                form={{ id: formId, pending: saving, fields: EMPLOYEE_FORM_FIELDS, submitLabel: employee ? "Actualizar Registro" : "Confirmar Contratación" }}
                identityOptions={{
                    overrideSubtitle: employee ? `Ficha de Personal • ${employee.display_id} • ${employee.contact_detail?.name}` : "Ficha de Personal • Recursos Humanos",
                }}
            >
                {renderTabs()}
            </EntityDrawer>
            {/* The footer submits this form by id; the fields live in several tabs, so it holds none. */}
            {open && <form id={formId} onSubmit={form.handleSubmit(onSubmit, onSubmitError)} />}
            {recordActions.dialogs}
        </Form>
    )
}
