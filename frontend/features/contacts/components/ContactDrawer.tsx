"use client"

import { useEffect, useState } from "react"
import { useFormWithToast } from "@/hooks/useFormWithToast"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { ActionConfirmModal, Chip, FormSelectionGroup, LabeledInput, Section } from "@/components/shared"
import { Form, FormControl, FormField, FormItem } from "@/components/ui/form"
import { EntityDrawer, relationsTab, useRecordActions } from "@/features/_shared"
import { DocumentRelationsTab } from "@/features/documents"
import { formatRUT } from "@/lib/utils/format"
import { getFieldErrorMessage } from "@/lib/errors"
import { getDomainConceptCode, getDomainConceptTitle } from "@/lib/entity-registry"
import { Banknote, Mail, MapPin, Package, Scale, ShoppingCart, User, Wand2 } from "lucide-react"
import { contactActions } from "../contactActions"
import { useContact, useContactCreditLedger, useContactInsights, useContactMutations } from "../hooks/useContacts"
import { useContactRecordActions } from "../hooks/useContactRecordActions"
import { useDefaultCustomer, useDefaultVendor } from "../hooks/useContactDefaults"
import type { Contact, ContactPayload } from "../types"
import { CONTACT_FORM_FIELDS, contactDefaults, contactSchema, contactToFormValues, type ContactFormValues } from "./contact/schema"
import { InsightsTable } from "./contact/InsightsTable"
import { CreditLedgerTable } from "./contact/CreditLedgerTable"

export interface ContactDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    /** Absent → create. */
    contact?: Contact | null
    /** The detail (with `edit_lock`) is still loading (ADR-0170): the form stays disabled. */
    recordPending?: boolean
    onSuccess?: (contact?: Contact) => void
    /** "screen" covers the whole viewport (use from inside another panel); default keeps the embedded layout. */
    boundary?: "screen" | "embedded"
    showOverlay?: boolean
}

/** Ficha de un contacto (cliente, proveedor, socio) — arquetipo maestro (ADR-0170). */
export default function ContactDrawer({ open, onOpenChange, contact, recordPending = false, onSuccess, boundary, showOverlay }: ContactDrawerProps) {
    const [confirmReplacement, setConfirmReplacement] = useState<{ type: "customer" | "vendor" | null, name: string }>({ type: null, name: "" })
    const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false)
    const [activeTab, setActiveTab] = useState("profile")
    const c = contact ?? null
    const { createContact, updateContact, isCreating, isUpdating } = useContactMutations()
    const { data: insightsData } = useContactInsights(c?.id)

    const form = useFormWithToast<ContactFormValues>({
        schema: contactSchema,
        defaultValues: c ? contactToFormValues(c) : contactDefaults(),
    })

    const { defaultCustomer } = useDefaultCustomer(open)
    const { defaultVendor } = useDefaultVendor(open)

    // A caller that only knows the id (no name yet) still gets its data.
    const { data: contactDetails } = useContact(c?.id && !c.name ? c.id : undefined)
    const record = contactDetails ?? c

    useInitializeDrawerForm({
        form,
        open,
        initialData: contactDetails || (c?.name ? c : null),
        recordPending,
        defaultValues: contactDefaults,
        mapData: contactToFormValues,
    })

    const { data: ledgerData = [], isLoading: loadingLedger } = useContactCreditLedger(c?.id && activeTab === "credit" ? c.id : undefined)

    useEffect(() => {
        if (!open) requestAnimationFrame(() => setActiveTab("profile"))
    }, [open])

    // Record actions: same definition, confirmation and permission as the row (ADR-0171).
    const recordActions = useContactRecordActions()
    const { forDrawer } = useRecordActions(contactActions, recordActions.ctx, "contacts.contact")

    const saveContact = async (values: ContactFormValues) => {
        try {
            const saved = c?.id
                ? await updateContact({ id: c.id, payload: values as ContactPayload })
                : await createContact(values as ContactPayload)
            onSuccess?.(saved)
            onOpenChange(false)
        } catch (error: unknown) {
            // Toast is shown by the hook; also surface duplicate RUT under the field.
            const taxIdMessage = getFieldErrorMessage(error, "tax_id")
            if (taxIdMessage) form.setError("tax_id", { type: "server", message: taxIdMessage })
        }
    }

    const onSubmit = async (values: ContactFormValues) => {
        if (values.is_default_customer && defaultCustomer && defaultCustomer.id !== c?.id) {
            setConfirmReplacement({ type: "customer", name: defaultCustomer.name })
            setIsConfirmModalOpen(true)
            return
        }
        if (values.is_default_vendor && defaultVendor && defaultVendor.id !== c?.id) {
            setConfirmReplacement({ type: "vendor", name: defaultVendor.name })
            setIsConfirmModalOpen(true)
            return
        }
        await saveContact(values)
    }

    const renderForm = (locked: boolean) => (
        <Form {...form}>
            <form id="contact-form" onSubmit={form.handleSubmit(onSubmit)}>
                    <div className="space-y-8">
                    <div className="space-y-4">
                        <Section.Header spaced title="Identidad del Contacto" icon={User} />
                        <div className="grid grid-cols-4 gap-6">
                            <FormField
                                control={form.control}
                                name="name"
                                render={({ field, fieldState }) => (
                                    <FormItem className="col-span-2">
                                        <FormControl>
                                            <LabeledInput
                                                label="Nombre / Razón Social"
                                                required
                                                placeholder="Ej: Juan Pérez o Empresa SpA"
                                                error={fieldState.error?.message}
                                                {...field}
                                            />
                                        </FormControl>
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={form.control}
                                name="tax_id"
                                render={({ field, fieldState }) => (
                                    <FormItem className="col-span-2">
                                        <FormControl>
                                            <LabeledInput
                                                label="RUT / Tax ID"
                                                required
                                                placeholder="12.345.678-9"
                                                error={fieldState.error?.message}
                                                {...field}
                                                onChange={(e) => field.onChange(formatRUT(e.target.value))}
                                            />
                                        </FormControl>
                                    </FormItem>
                                )}
                            />
                        </div>
                    </div>

                    <div className="space-y-4">
                        <Section.Header spaced title="Información de Contacto" icon={Mail} />
                        <div className="grid grid-cols-4 gap-6">
                            <FormField
                                control={form.control}
                                name="email"
                                render={({ field, fieldState }) => (
                                    <FormItem className="col-span-2">
                                        <FormControl>
                                            <LabeledInput
                                                label="Email (opcional)"
                                                type="email"
                                                placeholder="ejemplo@correo.com"
                                                error={fieldState.error?.message}
                                                {...field}
                                            />
                                        </FormControl>
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={form.control}
                                name="phone"
                                render={({ field, fieldState }) => (
                                    <FormItem className="col-span-2">
                                        <FormControl>
                                            <LabeledInput
                                                label="Teléfono (opcional)"
                                                placeholder="+56 9 ..."
                                                error={fieldState.error?.message}
                                                {...field}
                                            />
                                        </FormControl>
                                    </FormItem>
                                )}
                            />
                        </div>
                    </div>

                    <div className="space-y-4">
                        <Section.Header spaced title="Ubicación" icon={MapPin} />
                        <div className="grid grid-cols-4 gap-6">
                            <FormField
                                control={form.control}
                                name="address"
                                render={({ field, fieldState }) => (
                                    <FormItem className="col-span-3">
                                        <FormControl>
                                            <LabeledInput
                                                label="Dirección (opcional)"
                                                placeholder="Calle, Número, Depto"
                                                error={fieldState.error?.message}
                                                {...field}
                                            />
                                        </FormControl>
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={form.control}
                                name="city"
                                render={({ field, fieldState }) => (
                                    <FormItem className="col-span-1">
                                        <FormControl>
                                            <LabeledInput
                                                label="Ciudad / Comuna (opcional)"
                                                placeholder="Santiago"
                                                error={fieldState.error?.message}
                                                {...field}
                                            />
                                        </FormControl>
                                    </FormItem>
                                )}
                            />
                        </div>
                    </div>
                    <div className="space-y-4">
                        <Section.Header spaced title="Roles y Preferencias" icon={Scale} />

                        {(() => {
                            const isDefaultCustomer = form.watch('is_default_customer')
                            const isDefaultVendor = form.watch('is_default_vendor')
                            const commercialValue = isDefaultCustomer ? "customer" : isDefaultVendor ? "vendor" : "none"
                            return (
                                <FormSelectionGroup
                                    mode="single"
                                    label="Predeterminado en documentos"
                                    icon={<Scale className="h-4 w-4" />}
                                    columns={2}
                                    // A fieldset does not stop clicks on div radios: lock the group itself.
                                    disabled={locked}
                                    value={commercialValue === "none" ? null : commercialValue}
                                    onChange={(value) => {
                                        form.setValue('is_default_customer', value === 'customer', { shouldDirty: true })
                                        form.setValue('is_default_vendor', value === 'vendor', { shouldDirty: true })
                                    }}
                                    items={[
                                        {
                                            value: "customer",
                                            label: "Cliente por defecto",
                                            description: defaultCustomer && defaultCustomer.id !== c?.id
                                                ? `Actual: ${defaultCustomer.name}`
                                                : `Se selecciona automáticamente en nuevas ${getDomainConceptCode('ov')}`,
                                            icon: <ShoppingCart className="h-5 w-5" aria-hidden />,
                                        },
                                        {
                                            value: "vendor",
                                            label: "Proveedor por defecto",
                                            description: defaultVendor && defaultVendor.id !== c?.id
                                                ? `Actual: ${defaultVendor.name}`
                                                : "Se selecciona automáticamente en nuevas OC",
                                            icon: <Package className="h-5 w-5" aria-hidden />,
                                        },
                                    ]}
                                />
                            )
                        })()}

                        <div className="space-y-2">
                            <h4 className="text-2xs font-bold uppercase tracking-looser">Roles activos</h4>
                            <div className="flex flex-wrap gap-1">
                                {c?.id && (c.active_roles ?? []).length > 0 ? (
                                    (c.active_roles ?? []).map(value => (
                                        <Chip.Category key={value} domain="contact_type" value={value} size="sm" />
                                    ))
                                ) : (
                                    <span className="text-xs text-muted-foreground">Sin roles asignados</span>
                                )}
                            </div>
                        </div>
                    </div>

                </div>
            </form>
        </Form>
    )

    return (
        <>
            <EntityDrawer
                archetype="master"
                label="contacts.contact"
                record={record}
                recordPending={recordPending}
                open={open}
                onOpenChange={onOpenChange}
                actions={forDrawer(record)}
                form={{ id: "contact-form", pending: isCreating || isUpdating, fields: CONTACT_FORM_FIELDS }}
                boundary={boundary}
                showOverlay={showOverlay}
            >
                {(ctx) => record?.id ? (
                    <EntityDrawer.Tabs
                        activeTab={activeTab}
                        onTabChange={setActiveTab}
                        tabs={[
                            // forceMount: the footer submits `contact-form` from any tab.
                            { value: "profile", label: "Perfil", icon: User, form: true, forceMount: true, className: "p-6", content: renderForm(ctx.readOnly || recordPending) },
                            {
                                value: "sales", label: "Cliente", icon: ShoppingCart, badge: insightsData?.sales?.count || 0, noPadding: true,
                                content: <InsightsTable data={insightsData?.sales?.orders || []} type="sale" title={`Historial de Ventas (${getDomainConceptCode("ov")})`} icon={ShoppingCart} />,
                            },
                            {
                                value: "purchases", label: "Proveedor", icon: Package, badge: insightsData?.purchases?.count || 0, noPadding: true,
                                content: <InsightsTable data={insightsData?.purchases?.orders || []} type="purchase" title="Historial de Compras (OC)" icon={Package} />,
                            },
                            {
                                value: "work_orders", label: "Relacionado", icon: Wand2, badge: insightsData?.work_orders?.count || 0, noPadding: true,
                                content: <InsightsTable data={insightsData?.work_orders?.orders || []} type="work_order" title={`Historial de ${getDomainConceptTitle("ot", true)}`} icon={Wand2} />,
                            },
                            {
                                value: "credit", label: "Crédito", icon: Banknote, noPadding: true,
                                content: <CreditLedgerTable data={ledgerData} loading={loadingLedger} />,
                            },
                            // Solo socios: hoy el único vínculo propio del contacto es su ficha de socio.
                            {
                                ...relationsTab("contacts.contact", record.id),
                                hidden: !record.is_partner,
                                content: <DocumentRelationsTab label="contacts.contact" id={record.id} sectionActions={{}} rowActions={() => []} />,
                            },
                        ]}
                    />
                ) : <div className="p-6">{renderForm(ctx.readOnly)}</div>}
            </EntityDrawer>

            <ActionConfirmModal
                open={isConfirmModalOpen}
                onOpenChange={setIsConfirmModalOpen}
                title="Cambiar preferencia comercial"
                variant="warning"
                onConfirm={() => {
                    // Vuelve a pasar por el envío del formulario: el cierre tras guardar ocurre dentro de
                    // `handleSubmit` y la guarda de cambios sin guardar no lo bloquea (useDirtyGuard).
                    void form.handleSubmit(saveContact)()
                    setIsConfirmModalOpen(false)
                }}
                confirmText="Confirmar cambio"
                description={
                    <div className="space-y-2">
                        <p>
                            <strong>{confirmReplacement.name}</strong> es actualmente el {confirmReplacement.type === "customer" ? "cliente" : "proveedor"} predeterminado.
                        </p>
                        <p>
                            Al guardar, <strong>{c?.name || "este contacto"}</strong> lo reemplazará como {confirmReplacement.type === "customer" ? "cliente" : "proveedor"} predeterminado.
                        </p>
                        <p className="text-xs text-muted-foreground">
                            Esta preferencia controla qué contacto se selecciona automáticamente al crear nuevas {confirmReplacement.type === "customer" ? "ordenes de venta" : "órdenes de compra"}.
                        </p>
                    </div>
                }
            />
            {recordActions.dialogs}
        </>
    )
}
