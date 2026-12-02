"use client"

import { useState } from "react"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { showApiError } from "@/lib/errors"
import { toast } from "sonner"
import { Banknote, CreditCard, Landmark, Smartphone, FileCheck, CircleHelp, Lock, Settings2, type LucideIcon } from "lucide-react"
import { usePaymentMethods, useTerminalDevices, type Terminal, type TerminalCreatePayload, type TerminalUpdatePayload } from "@/features/treasury"
import { Form, FormField } from "@/components/ui/form"
import { Banner, LabeledInput, LabeledSelect, FormSelectionGroup, Section, FormStack , FormGrid } from "@/components/shared"
import { useDocumentRelations, relationsTotal } from "@/features/documents"
import { EntityDrawer, relationsTab, useRecordActions } from "@/features/_shared"
import { usePosTerminals } from "../hooks/usePosTerminals"
import { usePosTerminalRecordActions } from "../hooks/usePosTerminalRecordActions"
import { posTerminalActions } from "../posTerminalActions"

/** Etiqueta documental del modelo POSTerminal en el backend (relaciones con sus sesiones). */
const TERMINAL_RELATIONS_LABEL = "treasury.posterminal"

const terminalSchema = z.object({
    name: z.string().min(1, "El nombre es requerido"),
    code: z.string().min(1, "El código es requerido"),
    location: z.string().optional(),
    serial_number: z.string().optional(),
    ip_address: z.string().optional(),
    device_id: z.string().optional(),
})

type TerminalFormValues = z.infer<typeof terminalSchema>

interface PosTerminalDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    /** Absent → create. */
    terminal?: Terminal | null
    /** The detail (with `edit_lock`) is still loading (ADR-0170): the form stays disabled. */
    recordPending?: boolean
    onSuccess?: () => void
}

const TERMINAL_FORM_FIELDS = ["name", "code", "location", "ip_address", "device_id"]

/** Ficha de una caja POS: configuración y métodos de pago — arquetipo maestro (ADR-0170). */
export function PosTerminalDrawer({ open, onOpenChange, terminal, recordPending = false, onSuccess }: PosTerminalDrawerProps) {
    // Con una sesión POS abierta la caja no se modifica ni se archiva (el backend lo rechaza igual).
    const sessionLocked = !!terminal?.pos_session_locked

    const [isSubmitting, setIsSubmitting] = useState(false)
    const { data: relations } = useDocumentRelations(TERMINAL_RELATIONS_LABEL, terminal?.id ?? null)
    const [selectedMethodIds, setSelectedMethodIds] = useState<number[]>([])

    const { saveTerminal } = usePosTerminals()
    const { methods: allPaymentMethods } = usePaymentMethods()
    const { devices: allDevices } = useTerminalDevices()

    const allMethods = allPaymentMethods.filter(m => m.is_active && m.allow_for_sales === true)

    const form = useForm<TerminalFormValues>({
        resolver: zodResolver(terminalSchema),
        defaultValues: {
            name: "",
            code: "",
            location: "",
            serial_number: "",
            ip_address: "",
            device_id: "",
        }
    })

    useInitializeDrawerForm({
        form,
        open,
        initialData: terminal,
        recordPending,
        mapData: (data) => {
            setSelectedMethodIds(data.allowed_payment_methods?.map(m => m.id) ?? [])
            return {
                name: data.name,
                code: data.code,
                location: data.location || "",
                serial_number: data.serial_number || "",
                ip_address: data.ip_address || "",
                device_id: (() => {
                    const dId = data.payment_terminal_device;
                    return typeof dId === 'object' && dId !== null ? (dId as { id: number }).id.toString() : dId?.toString() || "";
                })(),
            }
        },
        defaultValues: () => {
            setSelectedMethodIds([])
            return {
                name: "",
                code: "",
                location: "",
                serial_number: "",
                ip_address: "",
                device_id: "",
            }
        },
    })

    const handlePaymentMethodsChange = (methodIds: Array<string | number>) => {
        const nextIds = methodIds.map(Number)
        const selectedCashMethods = allMethods.filter(method =>
            nextIds.includes(method.id) && method.method_type === 'CASH'
        )
        if (selectedCashMethods.length > 1) {
            toast.warning("Solo se puede seleccionar 1 método de EFECTIVO (Caja) por punto de venta.")
            return
        }
        setSelectedMethodIds(nextIds)
    }

    const onSubmit = async (values: TerminalFormValues) => {
        setIsSubmitting(true)
        try {
            const selectedCashMethod = allMethods.find(m =>
                selectedMethodIds.includes(m.id) && m.method_type === 'CASH'
            )
            const defaultAccount = selectedCashMethod ? selectedCashMethod.treasury_account : null

            const payload = {
                name: values.name,
                code: values.code,
                location: values.location || "",
                serial_number: values.serial_number || "",
                ip_address: values.ip_address || null,
                payment_terminal_device: (values.device_id === "none" || !values.device_id) ? null : Number(values.device_id),
                allowed_payment_method_ids: selectedMethodIds,
                default_treasury_account: defaultAccount
            }

            await saveTerminal({ id: terminal?.id, payload: payload as unknown as TerminalCreatePayload | TerminalUpdatePayload })
            toast.success(terminal ? "Punto de Venta actualizado correctamente" : "Punto de Venta creado correctamente")
            onSuccess?.()
            onOpenChange(false)
        } catch (error: unknown) {
            showApiError(error, "Error al guardar el punto de venta")
        } finally {
            setIsSubmitting(false)
        }
    }

    const typeOrder = ['CASH', 'CARD', 'TRANSFER', 'CHECK', 'OTHER']
    const typeIcons: Record<string, LucideIcon> = {
        CASH: Banknote,
        TERMINAL: Smartphone,
        CARD: CreditCard,
        TRANSFER: Landmark,
        CHECK: FileCheck,
        OTHER: CircleHelp,
    }

    const getTypeLabel = (type: string) => {
        const labels: Record<string, string> = {
            'CASH': 'Efectivo',
            'CARD': 'Tarjetas (Débito / Crédito)',
            'TRANSFER': 'Transferencias',
            'CHECK': 'Cheques',
            'OTHER': 'Otros'
        }
        return labels[type] || type
    }

    const methodsGrouped = allMethods.reduce((acc, method) => {
        let type = method.method_type
        if (type === 'DEBIT_CARD' || type === 'CREDIT_CARD') {
            type = 'CARD'
        }
        if (!acc[type]) acc[type] = []
        acc[type].push(method)
        return acc
    }, {} as Record<string, Array<{ id: number; name: string; treasury_account_name: string; method_type: string }>>)

    // Record actions: same definition, confirmation and permission as the row (ADR-0171).
    const recordActions = usePosTerminalRecordActions()
    const { forDrawer } = useRecordActions(posTerminalActions, recordActions.ctx, "treasury.posterminal")

    const renderForm = (locked: boolean) => (
        <Form {...form}>
            <form id="terminal-form" onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                {/* Custom radio groups sit in a div: the fieldset does not lock them, `locked` does. */}
                {sessionLocked && (
                    <Banner tone="warning" icon={Lock} bleed="lg" title="Sesión POS abierta">
                        Esta caja no se puede modificar ni archivar hasta cerrar su sesión. Lo mismo vale para sus
                        métodos de pago, cuentas de tesorería y cuentas contables vinculadas.
                    </Banner>
                )}
                <fieldset disabled={locked || sessionLocked} className="contents">
<FormGrid>
<FormGrid.Item span={2}>
                                    <FormField
                                        control={form.control}
                                        name="name"
                                        render={({ field }) => (
                                            <LabeledInput
                                                label="Nombre"
                                                required
                                                {...field}
                                                placeholder="Ej: Mostrador Principal"
                                            />
                                        )}
                                    />
</FormGrid.Item>
<FormGrid.Item span={2}>
                                    <FormField
                                        control={form.control}
                                        name="code"
                                        render={({ field }) => (
                                            <LabeledInput
                                                label="Código"
                                                required
                                                {...field}
                                                placeholder="TERM-01"
                                                className="uppercase"
                                            />
                                        )}
                                    />
</FormGrid.Item>
<FormGrid.Item span={2}>
                                    <FormField
                                        control={form.control}
                                        name="location"
                                        render={({ field }) => (
                                            <LabeledInput
                                                label="Ubicación"
                                                {...field}
                                                placeholder="Ej: Entrada"
                                            />
                                        )}
                                    />
</FormGrid.Item>
<FormGrid.Item span={2}>
                                    <FormField
                                        control={form.control}
                                        name="ip_address"
                                        render={({ field }) => (
                                            <LabeledInput
                                                    label="IP (opcional)"
                                                {...field}
                                                placeholder="192.168.1.100"
                                            />
                                        )}
                                    />
                                    
</FormGrid.Item>
<FormGrid.Item span={2}>
                                    <FormField
                                            control={form.control}
                                            name="device_id"
                                            render={({ field }) => (
                                                <LabeledSelect
                                                    label="Terminal de cobro"
                                                    placeholder="Sin terminal de cobro"
                                                    value={field.value || ""}
                                                    onChange={field.onChange}
                                                    options={[
                                                        { value: "none", label: "Ninguno (Manual)" },
                                                        ...allDevices.map(dev => ({
                                                            value: dev.id.toString(),
                                                            label: `${dev.name} (${dev.provider_name})`
                                                        }))
                                                    ]}
                                                />
                                            )}
                                        />
</FormGrid.Item>
                                </FormGrid>


                                <FormStack level="sections">
                                    <Section.Header title="Métodos de Pago Permitidos" icon={CreditCard} />

                                    <FormStack level="sections">
                                        {typeOrder.map(type => {
                                            const groupMethods = methodsGrouped[type] || []
                                            if (groupMethods.length === 0) return null

                                            const TypeIcon = typeIcons[type]
                                            return (
                                                <FormSelectionGroup
                                                    key={type}
                                                    mode="multiple"
                                                    label={getTypeLabel(type)}
                                                    icon={TypeIcon ? <TypeIcon className="h-4 w-4" /> : undefined}
                                                    columns={2}
                                                    value={selectedMethodIds}
                                                    onChange={handlePaymentMethodsChange}
                                                    disabled={locked || sessionLocked}
                                                    items={groupMethods.map((method) => ({
                                                        value: method.id,
                                                        label: method.name,
                                                        eyebrow: `Cta: ${method.treasury_account_name}`,
                                                    }))}
                                                />
                                            )
                                        })}
                                    </FormStack>
                                </FormStack>
                </fieldset>
            </form>
        </Form>
    )

    return (
        <>
            <EntityDrawer
                archetype="master"
                label="treasury.posterminal"
                size="complex"
                record={terminal}
                recordPending={recordPending}
                open={open}
                onOpenChange={onOpenChange}
                // Partial data (an EntityBadge row) must not drive the toggle: wait for the detail.
                actions={recordPending ? [] : forDrawer(terminal)}
                form={{ id: "terminal-form", pending: isSubmitting, disabled: sessionLocked, fields: TERMINAL_FORM_FIELDS, submitLabel: terminal ? undefined : "Crear Punto de Venta" }}
                identityOptions={{
                    feminine: true,
                    overrideSubtitle: terminal ? terminal.code : "Configuración del punto de venta y asignación de métodos de pago.",
                }}
            >
                {(ctx) => terminal ? (
                    <EntityDrawer.Tabs
                        tabs={[
                            // forceMount: the footer submits `terminal-form` from any tab.
                            { value: "config", label: "Configuración", icon: Settings2, form: true, forceMount: true, content: renderForm(ctx.readOnly || recordPending) },
                            { ...relationsTab(TERMINAL_RELATIONS_LABEL, terminal.id), badge: relationsTotal(relations) },
                        ]}
                    />
                ) : renderForm(ctx.readOnly)}
            </EntityDrawer>
            {recordActions.dialogs}
        </>
    )
}

export default PosTerminalDrawer
