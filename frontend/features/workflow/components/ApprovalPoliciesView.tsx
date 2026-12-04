"use client"

import { useState } from "react"
import { Controller, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { ActionConfirmModal, BaseModal, CardSkeleton, DataCell, Section } from "@/components/shared"
import { formatCurrency } from "@/lib/money"
import { useApprovalPolicies } from "../hooks/useWorkflowQueries"
import { useSaveApprovalPolicy, useDeleteApprovalPolicy } from "../hooks/useWorkflowMutations"
import type { ApprovalPolicy } from "../api/workflowApi"

// ─── Schema ───────────────────────────────────────────────────────────────────

const policySchema = z.object({
    document_type: z.string().min(1, "Campo requerido"),
    min_amount: z.string().optional().nullable(),
    required_permission: z.string().optional(),
    forbid_self_approval: z.boolean(),
    approvals_required: z.number().int().min(1, "Mínimo 1 aprobación"),
})

type PolicyFormValues = z.infer<typeof policySchema>

const DOCUMENT_TYPES = [
    { value: "production.workorder", label: "Orden de trabajo" },
    { value: "sales.saleorder", label: "Orden de venta" },
    { value: "purchasing.purchaseorder", label: "Orden de compra" },
    { value: "billing.invoice", label: "Factura" },
]

function summarize(policy: ApprovalPolicy): string {
    return [
        policy.approvals_required > 1 ? `${policy.approvals_required} aprobaciones` : "1 aprobación",
        policy.min_amount ? `monto mínimo ${formatCurrency(Number(policy.min_amount))}` : null,
        policy.required_permission ? `permiso ${policy.required_permission}` : null,
        policy.forbid_self_approval ? "sin auto-aprobación" : null,
    ].filter(Boolean).join(" · ")
}

const documentTitle = (documentType: string) =>
    DOCUMENT_TYPES.find((item) => item.value === documentType)?.label ?? documentType

// ─── PolicyForm ───────────────────────────────────────────────────────────────

interface PolicyFormProps {
    defaultValues?: Partial<PolicyFormValues>
    onSubmit: (values: PolicyFormValues) => void
}

function PolicyForm({ defaultValues, onSubmit }: PolicyFormProps) {
    const { register, handleSubmit, formState: { errors }, control } = useForm<PolicyFormValues>({
        resolver: zodResolver(policySchema),
        defaultValues: {
            document_type: "",
            min_amount: null,
            required_permission: "",
            forbid_self_approval: false,
            approvals_required: 1,
            ...defaultValues,
        },
    })

    const legacyType = defaultValues?.document_type && !DOCUMENT_TYPES.some((item) => item.value === defaultValues.document_type)
        ? defaultValues.document_type
        : null
    const errorText = (message?: string) => message && <p role="alert" className="mt-1 text-2xs text-destructive">{message}</p>

    return (
        <form id="policy-form" onSubmit={handleSubmit(onSubmit)}>
            <Section title="Datos de la política" description="A qué documentos aplica y cuántas aprobaciones exige.">
                <Section.Row
                    stackControl
                    title="Tipo de documento"
                    description="Obligatorio."
                    control={(
                        <div className="w-full @md:w-64">
                            <Controller
                                control={control}
                                name="document_type"
                                render={({ field }) => (
                                    <Select value={field.value} onValueChange={field.onChange}>
                                        <SelectTrigger aria-label="Tipo de documento" aria-invalid={!!errors.document_type} className="h-control-md w-full">
                                            <SelectValue placeholder="Seleccionar tipo de documento…" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {legacyType && <SelectItem value={legacyType}>{`Legado: ${legacyType}`}</SelectItem>}
                                            {DOCUMENT_TYPES.map((item) => (
                                                <SelectItem key={item.value} value={item.value}>{`${item.label} · ${item.value}`}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                            />
                            {errorText(errors.document_type?.message)}
                        </div>
                    )}
                />
                <Section.Row
                    stackControl
                    title="Monto mínimo (opcional)"
                    description="Aplica la política solo si el documento supera este monto."
                    control={<Input aria-label="Monto mínimo (opcional)" {...register("min_amount")} placeholder="ej. 500000" type="number" step="0.01" className="h-control-md w-full font-mono @md:w-64" />}
                />
                <Section.Row
                    stackControl
                    title="Permiso requerido (opcional)"
                    description="Si se especifica, solo usuarios con este permiso pueden aprobar."
                    control={<Input aria-label="Permiso requerido (opcional)" {...register("required_permission")} placeholder="ej. sales.approve_saleorder" className="h-control-md w-full @md:w-64" />}
                />
                <Section.Row
                    stackControl
                    title="Aprobaciones requeridas"
                    description="Mínimo 1."
                    control={(
                        <div className="w-full @md:w-64">
                            <Input aria-label="Aprobaciones requeridas" aria-invalid={!!errors.approvals_required} {...register("approvals_required", { valueAsNumber: true })} type="number" min={1} className="h-control-md font-mono" />
                            {errorText(errors.approvals_required?.message)}
                        </div>
                    )}
                />
                <Section.Row
                    title="Prohibir auto-aprobación"
                    description="El creador del documento no podrá aprobarlo."
                    control={(
                        <Controller
                            control={control}
                            name="forbid_self_approval"
                            render={({ field }) => (
                                <Switch aria-label="Prohibir auto-aprobación" checked={field.value} onCheckedChange={field.onChange} />
                            )}
                        />
                    )}
                />
            </Section>
        </form>
    )
}

// ─── ApprovalPoliciesView ─────────────────────────────────────────────────────

export function ApprovalPoliciesView() {
    const { data: policies, isLoading, isError, refetch } = useApprovalPolicies()
    // Si falla un refresco se sigue mostrando lo ya cargado.
    const loadFailed = isError && !policies
    const { mutate: save, isPending: isSaving } = useSaveApprovalPolicy()
    const { mutate: remove } = useDeleteApprovalPolicy()

    const [dialogOpen, setDialogOpen] = useState(false)
    const [editing, setEditing] = useState<ApprovalPolicy | null>(null)
    const [deleteTarget, setDeleteTarget] = useState<ApprovalPolicy | null>(null)

    function openNew() {
        setEditing(null)
        setDialogOpen(true)
    }

    function openEdit(policy: ApprovalPolicy) {
        setEditing(policy)
        setDialogOpen(true)
    }

    function handleSubmit(values: PolicyFormValues) {
        save(
            { ...values, id: editing?.id },
            { onSuccess: () => setDialogOpen(false) },
        )
    }

    if (isLoading) {
        return <CardSkeleton count={3} variant="list" />
    }

    const rows = policies ?? []

    return (
        <div className="space-y-4">
            <Section
                title="Políticas de aprobación"
                description="Se activan al aprobar un documento del tipo indicado; con monto mínimo, solo si lo supera. Para exigir varias aprobaciones, asigna la tarea a un grupo."
                count={loadFailed ? undefined : rows.length}
                isError={loadFailed}
                onRetry={() => { refetch() }}
                actions={<Section.Action text="Nueva política" icon={Plus} variant="outline" onClick={openNew} />}
                isEmpty={rows.length === 0}
                emptyTitle="Sin políticas configuradas"
                emptyDescription="Crea una política para controlar quién puede aprobar cada tipo de documento."
            >
                {rows.map((policy) => {
                    const title = documentTitle(policy.document_type)
                    return (
                        <Section.Row
                            key={policy.id}
                            title={title}
                            description={(
                                <>
                                    <span className="block font-mono">{policy.document_type}</span>
                                    <span className="block">{summarize(policy)}</span>
                                </>
                            )}
                            actions={(
                                <div className="flex shrink-0 items-center gap-1">
                                    <DataCell.Action action="edit" aria-label={`Editar política: ${title}`} onClick={() => openEdit(policy)} />
                                    <DataCell.Action action="delete" aria-label={`Eliminar política: ${title}`} onClick={() => setDeleteTarget(policy)} />
                                </div>
                            )}
                        />
                    )
                })}
            </Section>

            <ActionConfirmModal
                open={!!deleteTarget}
                onOpenChange={(open) => { if (!open) setDeleteTarget(null) }}
                variant="destructive"
                title="¿Eliminar política?"
                description={<>Se eliminará la política para <strong>{deleteTarget && documentTitle(deleteTarget.document_type)}</strong>. Esta acción no se puede deshacer.</>}
                confirmText="Eliminar"
                onConfirm={() => { if (deleteTarget) { remove(deleteTarget.id); setDeleteTarget(null) } }}
            />

            <BaseModal
                open={dialogOpen}
                onOpenChange={setDialogOpen}
                title={editing ? "Editar política" : "Nueva política de aprobación"}
                size="md"
                footer={
                    <Button type="submit" form="policy-form" disabled={isSaving}>
                        {isSaving ? "Guardando…" : "Guardar"}
                    </Button>
                }
            >
                <PolicyForm
                    defaultValues={editing ? {
                        document_type: editing.document_type,
                        min_amount: editing.min_amount,
                        required_permission: editing.required_permission,
                        forbid_self_approval: editing.forbid_self_approval,
                        approvals_required: editing.approvals_required,
                    } : undefined}
                    onSubmit={handleSubmit}
                />
            </BaseModal>
        </div>
    )
}
