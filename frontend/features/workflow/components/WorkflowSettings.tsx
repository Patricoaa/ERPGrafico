"use client"

import React, { useEffect, useCallback, useRef } from "react"
import { useForm, Controller } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { useQueryClient } from "@tanstack/react-query"
import { FadeIn, Section } from "@/components/shared"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { invalidateCrossFeature } from '@/lib/invalidation'
import { getDomainConceptCode, getDomainConceptTitle } from '@/lib/entity-registry'
import { CardSkeleton } from "@/components/shared"
import type { WorkflowRule, NotificationRule } from "@/types/entities"
import { useAutoSaveForm } from "@/hooks/useAutoSaveForm"
import { useCombinedAutoSaveStatus } from "@/hooks/useCombinedAutoSaveStatus"
import {
    useWorkflowRulesQuery,
    useNotificationRulesQuery,
    useWorkflowRecurrentSettingsQuery,
    workflowKeys,
    type WorkflowRecurrentSettings,
} from "../hooks/useWorkflowQueries"
import { ApprovalPoliciesView } from "./ApprovalPoliciesView"
import { AssignmentControl, RowSaveIndicator } from "./AssignmentControl"
import {
    useUpdateAssignmentRule,
    useCreateAssignmentRule,
    useUpdateWorkflowSettings,
    useUpdateNotificationRule,
    useCreateNotificationRule,
} from "../hooks/useWorkflowMutations"

// ─── Static data ──────────────────────────────────────────────────────────────

const TASK_TYPES = [
    { id: "OT_MATERIAL_APPROVAL",             name: "Aprobación de Stock",         description: "Validación de existencia de materiales." },
    { id: "OT_PREPRESS_APPROVAL",              name: "Pre-Prensa (Diseño)",          description: "Validación de archivos de diseño." },
    { id: "OT_PRESS_APPROVAL",                 name: "Prensa (Impresión)",           description: "Validación de salida de prensa." },
    { id: "OT_POSTPRESS_APPROVAL",             name: "Post-Prensa (Terminado)",      description: "Validación de acabados finales." },
    { id: "OT_OUTSOURCING_VERIFICATION_APPROVAL", name: "Verificación Tercerizados", description: "Recepción de trabajos externos." },
    { id: "OT_RECTIFICATION_APPROVAL",          name: "Rectificación",                description: "Validación final de consumos y producción." },
    { id: "CREDIT_POS_REQUEST",               name: "Aprobación de Crédito (POS)",  description: "Quien figure aquí aprueba en caja o desde su bandeja; el resto solo puede solicitar." },
]

const HUB_TASK_TYPES = [
    { id: "HUB_ORIGIN",   name: "Origen (Confirmación)", description: `Confirmar la ${getDomainConceptTitle('ov').toLowerCase()}/compra.` },
    { id: "HUB_LOGISTICS", name: "Logística",             description: "Despachar o recepcionar productos." },
    { id: "HUB_BILLING",  name: "Facturación",            description: "Emitir o registrar factura." },
    { id: "HUB_TREASURY", name: "Tesorería",              description: "Registrar pagos y conciliar." },
    { id: "OT_CREATION",  name: `Creación de ${getDomainConceptCode('ot')}`,         description: `Tarea para generar la ${getDomainConceptTitle('ot')} desde una ${getDomainConceptTitle('ov')} o manual.` },
]

const RECURRENT_TASK_TYPES = [
    { id: "F29_CREATE",   name: "Creación F29",   description: "Generar la declaración F29 del periodo anterior.",  dayField: "f29_creation_day" },
    { id: "F29_PAY",      name: "Pago F29",        description: "Registrar el pago del F29 del periodo anterior.",   dayField: "f29_payment_day" },
    { id: "PERIOD_CLOSE", name: "Cierre Contable", description: "Realizar el cierre del periodo contable.",           dayField: "period_close_day" },
]

const NOTIFICATION_TYPES = [
    { id: "POS_CREDIT_APPROVAL",    name: "Aprobaciones de Crédito (POS)",        description: "Notificar resultados de solicitudes de crédito." },
    { id: "SUBSCRIPTION_OC_CREATED", name: "Órdenes de Compra (Suscripciones)",   description: "Notificar cuando se generan OCs automáticas." },
    { id: "SUBSCRIPTION_ENDING",     name: "Suscripciones por terminar",          description: "Avisar antes del término de una suscripción." },
    { id: "LOW_MARGIN_ALERT",        name: "Alerta de Margen Bajo",               description: "Notificar cuando el costo de un producto almacenable deja el margen por debajo del umbral." },
]

// ─── Schemas ──────────────────────────────────────────────────────────────────

const assignmentSchema = z.object({
    mode: z.enum(["user", "group"]),
    assigned_user: z.number().nullable(),
    assigned_group: z.number().nullable(),
})
type AssignmentValues = z.infer<typeof assignmentSchema>

const daySchema = z.object({
    value: z.number().int().min(1).max(28),
})
type DayValues = z.infer<typeof daySchema>

const notificationSchema = z.object({
    mode: z.enum(["user", "group"]),
    assigned_user: z.number().nullable(),
    assigned_group: z.number().nullable(),
    notify_creator: z.boolean(),
})
type NotificationValues = z.infer<typeof notificationSchema>

const thresholdSchema = z.object({
    value: z.number().min(0),
})
type ThresholdValues = z.infer<typeof thresholdSchema>

// ─── Helpers ──────────────────────────────────────────────────────────────────

function ruleToAssignmentValues(rule: WorkflowRule | undefined): AssignmentValues {
    return {
        mode: (rule?.assigned_user ?? null) !== null ? "user" : "group",
        assigned_user: rule?.assigned_user ?? null,
        assigned_group: rule?.assigned_group ?? null,
    }
}

function createdRuleId(response: unknown): number | undefined {
    const id = (response as { id?: unknown } | undefined)?.id
    return typeof id === "number" ? id : undefined
}

/** Una regla sin usuario ni grupo no dice qué opción se eligió: se conserva la actual. */
function keepModeWhenUnassigned<T extends AssignmentValues>(next: T, mode: AssignmentValues["mode"]): T {
    return next.assigned_user === null && next.assigned_group === null ? { ...next, mode } : next
}

function notifRuleToValues(rule: NotificationRule | undefined): NotificationValues {
    return {
        mode: rule?.assigned_group ? "group" : "user",
        assigned_user: rule?.assigned_user ?? null,
        assigned_group: rule?.assigned_group ?? null,
        notify_creator: rule?.notify_creator ?? true,
    }
}

// ─── AssignmentRuleRow ────────────────────────────────────────────────────────

interface AssignmentRuleRowProps {
    taskType: { id: string; name: string; description: string }
    rule: WorkflowRule | undefined
}

const AssignmentRuleRow = React.memo(function AssignmentRuleRow({ taskType, rule }: AssignmentRuleRowProps) {
    const ruleRef = useRef(rule)
    ruleRef.current = rule

    const form = useForm<AssignmentValues>({
        resolver: zodResolver(assignmentSchema),
        defaultValues: ruleToAssignmentValues(rule),
    })

    useEffect(() => {
        if (!form.formState.isDirty) {
            form.reset(keepModeWhenUnassigned(ruleToAssignmentValues(ruleRef.current), form.getValues("mode")))
        }
    }, [rule, form])

    const { updateAssignmentRule } = useUpdateAssignmentRule()
    const { createAssignmentRule } = useCreateAssignmentRule()
    
    // La lista tarda en traer la regla recién creada: sin esto el siguiente cambio crearía otra.
    const createdIdRef = useRef<number | undefined>(undefined)
    const onSave = useCallback(async (data: AssignmentValues) => {
        const current = ruleRef.current
        const payload = {
            task_type: taskType.id,
            assigned_user: data.mode === "user" ? data.assigned_user : null,
            assigned_group: data.mode === "group" ? data.assigned_group : null,
        }
        const ruleId = current?.id ?? createdIdRef.current
        if (ruleId) {
            await updateAssignmentRule({ id: ruleId, data: payload })
        } else {
            createdIdRef.current = createdRuleId(await createAssignmentRule(payload))
        }
    }, [taskType.id, updateAssignmentRule, createAssignmentRule])

    const { status } = useAutoSaveForm({ form, onSave, debounceMs: 400 })
    const mode = form.watch("mode")
    const userVal = form.watch("assigned_user")
    const groupVal = form.watch("assigned_group")

    return (
        <Section.Row
            stackControl
            title={taskType.name}
            description={taskType.description}
            control={(
                <AssignmentControl
                    label={taskType.name}
                    mode={mode}
                    userValue={userVal}
                    groupValue={groupVal}
                    status={status}
                    onModeChange={(m) => {
                        form.setValue("mode", m)
                        if (m === "user") form.setValue("assigned_group", null)
                        else form.setValue("assigned_user", null)
                    }}
                    onUserChange={(v) => form.setValue("assigned_user", v)}
                    onGroupChange={(v) => form.setValue("assigned_group", v)}
                />
            )}
        />
    )
})

// ─── RecurrentRuleRow ─────────────────────────────────────────────────────────

interface RecurrentRuleRowProps {
    taskType: { id: string; name: string; description: string; dayField: string }
    rule: WorkflowRule | undefined
    dayValue: number | undefined
}

const RecurrentRuleRow = React.memo(function RecurrentRuleRow({ taskType, rule, dayValue }: RecurrentRuleRowProps) {
    const queryClient = useQueryClient()
    const ruleRef = useRef(rule)
    ruleRef.current = rule

    // — Assignment form —
    const assignmentForm = useForm<AssignmentValues>({
        resolver: zodResolver(assignmentSchema),
        defaultValues: ruleToAssignmentValues(rule),
    })

    useEffect(() => {
        if (!assignmentForm.formState.isDirty) {
            assignmentForm.reset(keepModeWhenUnassigned(ruleToAssignmentValues(ruleRef.current), assignmentForm.getValues("mode")))
        }
    }, [rule, assignmentForm])

    const { updateAssignmentRule } = useUpdateAssignmentRule()
    const { createAssignmentRule } = useCreateAssignmentRule()
    
    // La lista tarda en traer la regla recién creada: sin esto el siguiente cambio crearía otra.
    const createdIdRef = useRef<number | undefined>(undefined)
    const onSaveAssignment = useCallback(async (data: AssignmentValues) => {
        const current = ruleRef.current
        const payload = {
            task_type: taskType.id,
            assigned_user: data.mode === "user" ? data.assigned_user : null,
            assigned_group: data.mode === "group" ? data.assigned_group : null,
        }
        const ruleId = current?.id ?? createdIdRef.current
        if (ruleId) {
            await updateAssignmentRule({ id: ruleId, data: payload })
        } else {
            createdIdRef.current = createdRuleId(await createAssignmentRule(payload))
        }
    }, [taskType.id, updateAssignmentRule, createAssignmentRule])

    const { status: assignmentStatus } = useAutoSaveForm({ form: assignmentForm, onSave: onSaveAssignment, debounceMs: 400 })

    // — Day form —
    const dayForm = useForm<DayValues>({
        resolver: zodResolver(daySchema),
        defaultValues: { value: dayValue ?? 1 },
    })

    useEffect(() => {
        if (!dayForm.formState.isDirty) {
            dayForm.reset({ value: dayValue ?? 1 })
        }
    }, [dayValue, dayForm])

    const { updateWorkflowSettings } = useUpdateWorkflowSettings()
    
    const onSaveDay = useCallback(async (data: DayValues) => {
        await updateWorkflowSettings({ [taskType.dayField]: data.value })
        invalidateCrossFeature(queryClient, [workflowKeys.recurrentSettings()])
    }, [taskType.dayField, updateWorkflowSettings, queryClient])

    const { status: dayStatus } = useAutoSaveForm({
        form: dayForm,
        onSave: onSaveDay,
        debounceMs: 400,
        validate: (v) =>
            (Number.isFinite(v.value) && Number.isInteger(v.value) && v.value >= 1 && v.value <= 28) ||
            "El día debe estar entre 1 y 28",
    })

    const combinedStatus = useCombinedAutoSaveStatus([assignmentStatus, dayStatus])
    const mode = assignmentForm.watch("mode")
    const userVal = assignmentForm.watch("assigned_user")
    const groupVal = assignmentForm.watch("assigned_group")

    return (
        <Section.Row
            stackControl
            title={taskType.name}
            description={taskType.description}
            control={(
                <AssignmentControl
                    label={taskType.name}
                    mode={mode}
                    userValue={userVal}
                    groupValue={groupVal}
                    status={combinedStatus}
                    onModeChange={(m) => {
                        assignmentForm.setValue("mode", m)
                        if (m === "user") assignmentForm.setValue("assigned_group", null)
                        else assignmentForm.setValue("assigned_user", null)
                    }}
                    onUserChange={(v) => assignmentForm.setValue("assigned_user", v)}
                    onGroupChange={(v) => assignmentForm.setValue("assigned_group", v)}
                >
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-muted-foreground">Día de generación</span>
                        <Controller
                            control={dayForm.control}
                            name="value"
                            render={({ field }) => (
                                <Input
                                    type="number"
                                    min="1"
                                    max="28"
                                    aria-label={`Día de generación: ${taskType.name}`}
                                    className="h-control-md w-20 font-mono"
                                    value={Number.isNaN(field.value) ? "" : field.value}
                                    onChange={(e) => field.onChange(
                                        e.target.value === "" ? NaN : parseInt(e.target.value, 10)
                                    )}
                                />
                            )}
                        />
                    </div>
                </AssignmentControl>
            )}
        />
    )
})

// ─── MarginThresholdInput ─────────────────────────────────────────────────────

const MarginThresholdInput = React.memo(function MarginThresholdInput({ initialValue }: { initialValue: number | undefined }) {
    const form = useForm<ThresholdValues>({
        resolver: zodResolver(thresholdSchema),
        defaultValues: { value: Number(initialValue ?? 0) },
    })

    // El DecimalField llega como texto ("10.00"): se compara como número para que el eco de un
    // guardado no reescriba el campo mientras se escribe.
    useEffect(() => {
        const serverValue = Number(initialValue ?? 0)
        if (!form.formState.isDirty && form.getValues("value") !== serverValue) {
            form.reset({ value: serverValue })
        }
    }, [initialValue, form])

    const { updateWorkflowSettings } = useUpdateWorkflowSettings()
    
    const onSave = useCallback(async (data: ThresholdValues) => {
        await updateWorkflowSettings({ low_margin_threshold_percent: data.value })
    }, [updateWorkflowSettings])

    const { status } = useAutoSaveForm({ form, onSave, debounceMs: 400 })

    return (
        <Section.Row
            stackControl
            title="Umbral de margen"
            description="Porcentaje mínimo antes de alertar. 0 = apagado."
            control={(
                <div className="flex w-full items-center gap-2 @md:w-64">
                    <Controller
                        control={form.control}
                        name="value"
                        render={({ field }) => (
                            <Input
                                type="number"
                                min="0"
                                step="0.01"
                                aria-label="Umbral de margen (%)"
                                className="h-control-md w-24 text-right font-mono"
                                value={field.value}
                                onChange={(e) => field.onChange(
                                    e.target.value === "" ? 0 : parseFloat(e.target.value)
                                )}
                            />
                        )}
                    />
                    <span className="text-xs text-muted-foreground">%</span>
                    <span className="ml-auto"><RowSaveIndicator status={status} /></span>
                </div>
            )}
        />
    )
})

// ─── NotificationRuleRow ──────────────────────────────────────────────────────

interface NotificationRuleRowProps {
    type: { id: string; name: string; description: string }
    rule: NotificationRule | undefined
    recurrentSettings: WorkflowRecurrentSettings | undefined
}

const NotificationRuleRow = React.memo(function NotificationRuleRow({ type, rule, recurrentSettings }: NotificationRuleRowProps) {
    const ruleRef = useRef(rule)
    ruleRef.current = rule

    const form = useForm<NotificationValues>({
        resolver: zodResolver(notificationSchema),
        defaultValues: notifRuleToValues(rule),
    })

    useEffect(() => {
        if (!form.formState.isDirty) {
            form.reset(keepModeWhenUnassigned(notifRuleToValues(ruleRef.current), form.getValues("mode")))
        }
    }, [rule, form])

    const { updateNotificationRule } = useUpdateNotificationRule()
    const { createNotificationRule } = useCreateNotificationRule()
    
    // La lista tarda en traer la regla recién creada: sin esto el siguiente cambio crearía otra.
    const createdIdRef = useRef<number | undefined>(undefined)
    const onSave = useCallback(async (data: NotificationValues) => {
        const current = ruleRef.current
        const payload = {
            notification_type: type.id,
            assigned_user: data.mode === "user" ? data.assigned_user : null,
            assigned_group: data.mode === "group" ? data.assigned_group : null,
            notify_creator: data.notify_creator,
        }
        const ruleId = current?.id ?? createdIdRef.current
        if (ruleId) {
            await updateNotificationRule({ id: ruleId, data: payload })
        } else {
            createdIdRef.current = createdRuleId(await createNotificationRule(payload))
        }
    }, [type.id, updateNotificationRule, createNotificationRule])

    const { status } = useAutoSaveForm({ form, onSave, debounceMs: 400 })
    const mode = form.watch("mode")
    const userVal = form.watch("assigned_user")
    const groupVal = form.watch("assigned_group")

    return (
        <>
            <Section.Row
                stackControl
                title={type.name}
                description={type.description}
                control={(
                    <AssignmentControl
                        label={type.name}
                        mode={mode}
                        userValue={userVal}
                        groupValue={groupVal}
                        status={status}
                        onModeChange={(m) => {
                            form.setValue("mode", m)
                            if (m === "user") form.setValue("assigned_group", null)
                            else form.setValue("assigned_user", null)
                        }}
                        onUserChange={(v) => form.setValue("assigned_user", v)}
                        onGroupChange={(v) => form.setValue("assigned_group", v)}
                    />
                )}
            />

            {/* Comparte formulario con la fila POS */}
            {type.id === "POS_CREDIT_APPROVAL" && (
                <Section.Row
                    title="Notificar al creador"
                    description="Quien inició la solicitud de crédito recibe la respuesta."
                    control={(
                        <Controller
                            control={form.control}
                            name="notify_creator"
                            render={({ field }) => (
                                <Switch aria-label="Notificar al creador" checked={field.value} onCheckedChange={field.onChange} />
                            )}
                        />
                    )}
                />
            )}

            {type.id === "LOW_MARGIN_ALERT" && (
                <MarginThresholdInput initialValue={recurrentSettings?.low_margin_threshold_percent} />
            )}
        </>
    )
})

// ─── WorkflowSettings ─────────────────────────────────────────────────────────

/** Coincide con el segmento de ruta y con `workflow_<tab>` del modal global. */
export type WorkflowTab = "approvals" | "tasks" | "notifications" | "policies"

interface WorkflowSettingsProps {
    activeTab: WorkflowTab
}

export function WorkflowSettings({ activeTab }: WorkflowSettingsProps) {
    const { rules = [], isLoading: rulesLoading } = useWorkflowRulesQuery()
    const { notificationRules: notifRules = [], isLoading: notifLoading } = useNotificationRulesQuery()
    const { recurrentSettings, isLoading: recurrentLoading } = useWorkflowRecurrentSettingsQuery()

    const isLoading = rulesLoading || notifLoading || recurrentLoading

    if (isLoading) {
        return (
            <div className="space-y-6">
                <CardSkeleton count={5} variant="list" />
            </div>
        )
    }

    const ruleByType = Object.fromEntries(rules.map((r) => [r.task_type, r]))
    const notifByType = Object.fromEntries(notifRules.map((r) => [r.notification_type, r]))

    return (
        <div className="flex flex-col flex-1 min-h-0">
            <Tabs value={activeTab} className="flex-1 min-h-0 flex flex-col">
                <FadeIn key={activeTab}>
                    <TabsContent value="approvals" className="mt-0 outline-none flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                        <Section title="Reglas de asignación" description="Un usuario recibe la tarea directamente; un grupo la deja disponible para cualquiera de sus miembros.">
                            {TASK_TYPES.map((type) => (
                                <AssignmentRuleRow key={type.id} taskType={type} rule={ruleByType[type.id]} />
                            ))}
                        </Section>
                    </TabsContent>

                    <TabsContent value="tasks" className="mt-0 outline-none flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-6">
                        <Section title="Tareas por etapa (HUB)" description="Se generan y completan automáticamente según el flujo del sistema.">
                            {HUB_TASK_TYPES.map((type) => (
                                <AssignmentRuleRow key={type.id} taskType={type} rule={ruleByType[type.id]} />
                            ))}
                        </Section>

                        <Section title="Tareas recurrentes mensuales" description="El día de generación indica cuándo se crea la tarea del periodo anterior.">
                            {RECURRENT_TASK_TYPES.map((type) => (
                                <RecurrentRuleRow
                                    key={type.id}
                                    taskType={type}
                                    rule={ruleByType[type.id]}
                                    dayValue={recurrentSettings?.[type.dayField]}
                                />
                            ))}
                        </Section>
                    </TabsContent>

                    <TabsContent value="notifications" className="mt-0 outline-none flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                        <Section title="Reglas de notificación" description="Quién recibe las alertas de campana. «Notificar al creador» avisa a quien inició el proceso; los grupos permiten sumar equipos completos.">
                            {NOTIFICATION_TYPES.map((type) => (
                                <NotificationRuleRow
                                    key={type.id}
                                    type={type}
                                    rule={notifByType[type.id]}
                                    recurrentSettings={recurrentSettings}
                                />
                            ))}
                        </Section>
                    </TabsContent>

                    <TabsContent value="policies" className="mt-0 outline-none flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                        <ApprovalPoliciesView />
                    </TabsContent>
                </FadeIn>
            </Tabs>
        </div>
    )
}
