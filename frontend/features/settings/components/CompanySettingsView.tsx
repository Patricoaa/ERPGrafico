"use client"

import React, { useEffect, useCallback, useState } from "react"
import Image from "next/image"
import { useForm, type Control, type Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"
import { useCompanySettings } from "@/features/settings"
import { Form, FormField } from "@/components/ui/form"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import ContactDrawer from "@/features/contacts"
import { Loader2, RefreshCw, Upload, Pencil } from "lucide-react"
import { DataCell, FadeIn, SkeletonShell, useSettingsSaveStatus, Section } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { formatRUT } from "@/lib/utils/format"
import { cn } from "@/lib/utils"
import { useAutoSaveForm } from "@/hooks/useAutoSaveForm"
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard"

import { resolveMediaUrl } from "@/lib/media-url"
import { type CompanySettings } from "@/features/settings/types"
import { contactsApi, useContact } from "@/features/contacts"

import {companySchema, type CompanyFormValues } from "./CompanySettingsView.schema"
import { type Contact } from "@/features/contacts"

interface TextRowProps {
    control: Control<CompanyFormValues>
    name: "name" | "tax_id" | "address" | "email" | "phone" | "trade_name" | "business_activity" | "website" | "logo_url"
    title: string
    description: string
    type?: "email"
    placeholder?: string
    multiline?: boolean
    mono?: boolean
    format?: (value: string) => string
}

function TextRow({ control, name, title, description, type, placeholder, multiline, mono, format }: TextRowProps) {
    return (
        <FormField
            control={control}
            name={name}
            render={({ field, fieldState }) => {
                const common = {
                    ...field,
                    value: field.value ?? "",
                    placeholder,
                    "aria-label": title,
                    "aria-invalid": !!fieldState.error,
                }
                return (
                    <Section.Row
                        stackControl
                        title={title}
                        description={description}
                        control={(
                            <div className="w-full @md:w-80">
                                {multiline ? (
                                    <Textarea {...common} rows={3} />
                                ) : (
                                    <Input
                                        {...common}
                                        type={type}
                                        className={cn("h-control-md", mono && "font-mono")}
                                        onChange={(event) => field.onChange(format ? format(event.target.value) : event.target.value)}
                                    />
                                )}
                                {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                            </div>
                        )}
                    />
                )
            }}
        />
    )
}

export function CompanySettingsView({ activeTab }: { activeTab: string }) {
    const { settings, isLoading, updateSettings } = useCompanySettings()

    const [syncing, setSyncing] = useState(false)
    const [contacts, setContacts] = useState<Contact[]>([])
    const [uploadingLogo, setUploadingLogo] = useState(false)
    const [isEditContactOpen, setIsEditContactOpen] = useState(false)
    const fileInputRef = React.useRef<HTMLInputElement>(null)

    const form = useForm<CompanyFormValues>({
        resolver: zodResolver(companySchema) as unknown as Resolver<CompanyFormValues>,
        mode: "onTouched",
        defaultValues: {
            name: "",
            trade_name: "",
            tax_id: "",
            address: "",
            phone: "",
            email: "",
            website: "",
            logo_url: "",
            logo: null,
            brand_color: "",
            business_activity: "",
            contact: null,
        }
    })

    useEffect(() => {
        if (settings) {
            form.reset({
                ...settings,
                brand_color: settings.brand_color || "",
                contact: settings.contact || null,
            })
        }
    }, [settings, form])

    useEffect(() => {
        const fetchContacts = async () => {
            try {
                // Use centralized API for robustness (handles paginated/non-paginated)
                const data = await contactsApi.getContacts()
                setContacts(Array.isArray(data) ? data : (data as { results: Contact[] }).results || [])
            } catch (error) {
                console.error("Error fetching contacts", error)
            }
        }
        fetchContacts()
    }, [])

    const onSave = useCallback(async (data: CompanyFormValues) => {
        await updateSettings(data as unknown as Partial<CompanySettings>)
    }, [updateSettings])

    const { status, invalidReason, lastSavedAt, retry } = useAutoSaveForm({ form, onSave, enabled: true })

    useSettingsSaveStatus({ status, invalidReason, lastSavedAt, retry })

    useUnsavedChangesGuard(status)

    const syncFromContact = useCallback(async (customId?: number | null) => {
        const idToSync = customId !== undefined ? customId : form.getValues("contact")
        if (!idToSync) return

        setSyncing(true)
        try {
            const contact = await contactsApi.getContact(idToSync)

            form.setValue("name", contact.name || "", { shouldDirty: true, shouldValidate: true })
            form.setValue("tax_id", contact.tax_id || "", { shouldDirty: true, shouldValidate: true })
            form.setValue("email", contact.email || "", { shouldDirty: true, shouldValidate: true })
            form.setValue("phone", contact.phone || "", { shouldDirty: true, shouldValidate: true })
            form.setValue("address", contact.address || "", { shouldDirty: true, shouldValidate: true })

            if (customId === undefined) { // Only show toast if triggered manually, not on select change
                toast.success("Datos sincronizados desde el contacto")
            }
        } catch (error) {
            console.error("Error syncing contact:", error)
            if (customId === undefined) {
                toast.error("Error al sincronizar datos")
            }
        } finally {
            setSyncing(false)
        }
    }, [form])

    // The list row lacks fields (address, edit_lock): the drawer needs the detail or saving would blank them.
    const { data: contactDetail } = useContact(isEditContactOpen ? form.watch("contact") : undefined)

    if (isLoading && !settings) return <SkeletonShell isLoading ariaLabel="Cargando configuración..." />

    const linkedContactId = form.watch("contact")
    const isLinked = !!linkedContactId
    const selectedContact = contacts.find(c => c.id === linkedContactId)

    const control = form.control as unknown as Control<CompanyFormValues>

    const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return

        setUploadingLogo(true)
        const formData = new FormData()
        formData.append('logo', file)

        try {
            await updateSettings(formData)
            toast.success("Logo subido correctamente")
        } catch {
            toast.error("Error al subir el logo")
        } finally {
            setUploadingLogo(false)
        }
    }

    const handleRemoveLogo = async () => {
        try {
            await updateSettings({ logo: null, logo_url: "" })
            toast.success("Logo eliminado")
        } catch {
            toast.error("Error al eliminar el logo")
        }
    }

    return (
        <div className="w-full flex flex-col flex-1 min-h-0 space-y-6">
            <Form {...form}>
                <form className="space-y-6">
                <Tabs value={activeTab} className="w-full flex-1 min-h-0 flex flex-col m-0 p-0 border-0 outline-none">
                    <FadeIn key={activeTab}>
                        <TabsContent value="general" className="flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-6">
                            <Section title="Datos de la empresa" description="Identidad legal y contacto. Un contacto vinculado completa estos datos.">
                                <FormField
                                    control={control}
                                    name="contact"
                                    render={({ field, fieldState }) => (
                                        <Section.Row
                                            stackControl
                                            title="Contacto vinculado"
                                            description={isLinked
                                                ? "Los datos legales están sincronizados desde el contacto vinculado."
                                                : "Vincule un contacto para sincronizar razón social, RUT y dirección."}
                                            control={(
                                                <div className="w-full @md:w-80">
                                                    <div className="flex items-center gap-2">
                                                        <Select
                                                            value={field.value?.toString() || "none"}
                                                            onValueChange={(v) => {
                                                                const val = v === "none" ? null : parseInt(v)
                                                                field.onChange(val)

                                                                if (val) {
                                                                    // Automatically sync when contact is selected
                                                                    syncFromContact(val)
                                                                } else {
                                                                    // Clear fields if unlinking
                                                                    form.setValue("name", "", { shouldDirty: true })
                                                                    form.setValue("tax_id", "", { shouldDirty: true })
                                                                    form.setValue("email", "", { shouldDirty: true })
                                                                    form.setValue("phone", "", { shouldDirty: true })
                                                                    form.setValue("address", "", { shouldDirty: true })
                                                                }
                                                            }}
                                                        >
                                                            <SelectTrigger aria-label="Contacto vinculado" className="h-control-md min-w-0 flex-1 overflow-hidden *:data-[slot=select-value]:block *:data-[slot=select-value]:min-w-0 *:data-[slot=select-value]:truncate">
                                                                <SelectValue />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                <SelectItem value="none">Sin contacto vinculado</SelectItem>
                                                                {contacts.map((c) => (
                                                                    <SelectItem key={c.id} value={c.id.toString()}>
                                                                        {`${c.name} (${c.tax_id})`}
                                                                    </SelectItem>
                                                                ))}
                                                            </SelectContent>
                                                        </Select>
                                                        {isLinked && (
                                                            <DataCell.Action
                                                                action="edit"
                                                                title="Editar ficha de contacto"
                                                                aria-label="Editar ficha de contacto"
                                                                onClick={() => setIsEditContactOpen(true)}
                                                            />
                                                        )}
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="icon"
                                                            className="size-control-md shrink-0"
                                                            onClick={() => syncFromContact()}
                                                            disabled={syncing || !isLinked}
                                                            title="Sincronizar datos"
                                                            aria-label="Sincronizar datos"
                                                        >
                                                            <RefreshCw className={cn("h-4 w-4", syncing && "animate-spin")} />
                                                        </Button>
                                                    </div>
                                                    {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                                </div>
                                            )}
                                        />
                                    )}
                                />
                                {!isLinked && (
                                    <>
                                        <TextRow control={control} name="name" title="Razón social" description="Tal como aparece en documentos legales." placeholder="Ej: Mi Empresa S.A." />
                                        <TextRow control={control} name="tax_id" title="RUT" description="Formato 12.345.678-9." placeholder="12.345.678-9" mono format={formatRUT} />
                                        <TextRow control={control} name="address" title="Dirección" description="Calle, número, comuna y ciudad." multiline />
                                        <TextRow control={control} name="email" title="Email de contacto" description="Aparece en los documentos." type="email" />
                                        <TextRow control={control} name="phone" title="Teléfono" description="Número de contacto de la empresa." />
                                    </>
                                )}
                            </Section>

                            <Section title="Información comercial">
                                <TextRow control={control} name="trade_name" title="Nombre de fantasía" description="Nombre corto que muestra la aplicación." placeholder="Ej: Mi Tienda" />
                                <TextRow control={control} name="business_activity" title="Giro / actividad" description="Giro comercial registrado." placeholder="Ej: Venta de repuestos" />
                                <TextRow control={control} name="website" title="Sitio web" description="Dirección web de la empresa." placeholder="https://..." />
                            </Section>
                        </TabsContent>

                        <TabsContent value="branding" className="flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-6">
                            <Section title="Logo" description="Imagen de la empresa en la aplicación y los documentos.">
                                <Section.Row
                                    title="Logo de la empresa"
                                    description="PNG con fondo transparente, proporciones equilibradas."
                                    leading={(
                                        <span className="relative flex size-10 items-center justify-center overflow-hidden rounded-sm border border-dashed bg-muted/30">
                                            {uploadingLogo ? (
                                                <Loader2 className="h-4 w-4 animate-spin text-primary" aria-label="Subiendo logo" />
                                            ) : settings?.logo ? (
                                                <Image src={resolveMediaUrl(settings.logo) || ""} alt="Logo" fill className="object-contain p-1" />
                                            ) : (
                                                <Upload className="h-4 w-4 text-muted-foreground" aria-hidden />
                                            )}
                                        </span>
                                    )}
                                    actions={(
                                        <div className="flex shrink-0 items-center gap-2">
                                            <Section.Action
                                                variant="outline"
                                                icon={settings?.logo ? Pencil : Upload}
                                                text={settings?.logo ? "Cambiar" : "Subir logo"}
                                                onClick={() => fileInputRef.current?.click()}
                                                disabled={uploadingLogo}
                                            />
                                            {settings?.logo && (
                                                <DataCell.Action action="delete" title="Eliminar logo" aria-label="Eliminar logo" onClick={handleRemoveLogo} />
                                            )}
                                            <input
                                                type="file"
                                                ref={fileInputRef}
                                                className="hidden"
                                                accept="image/*"
                                                onChange={handleLogoUpload}
                                                disabled={uploadingLogo}
                                            />
                                        </div>
                                    )}
                                />
                                <TextRow control={control} name="logo_url" title="URL externa" description="Alternativa al archivo subido." placeholder="https://..." />
                            </Section>

                            <Section title="Color de marca">
                                <FormField
                                    control={control}
                                    name="brand_color"
                                    render={({ field, fieldState }) => (
                                        <Section.Row
                                            stackControl
                                            title="Color corporativo"
                                            description="Lo usa la plantilla Corporativa de los documentos impresos. Vacío: azul por defecto."
                                            control={(
                                                <div className="w-full @md:w-44">
                                                    <div className="flex items-center gap-2">
                                                        <input
                                                            type="color"
                                                            aria-label="Elegir color de marca"
                                                            value={field.value || "#1d4ed8"}
                                                            onChange={(e) => field.onChange(e.target.value)}
                                                            className="h-control-md w-12 shrink-0 cursor-pointer rounded-sm border border-input bg-background p-1"
                                                        />
                                                        <Input
                                                            {...field}
                                                            aria-label="Color de marca (hexadecimal)"
                                                            aria-invalid={!!fieldState.error}
                                                            placeholder="#1D4ED8"
                                                            maxLength={7}
                                                            className="h-control-md font-mono"
                                                        />
                                                    </div>
                                                    {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                                </div>
                                            )}
                                        />
                                    )}
                                />
                            </Section>
                        </TabsContent>
                    </FadeIn>
                </Tabs>
                </form>

                <ContactDrawer
                    open={isEditContactOpen}
                    onOpenChange={setIsEditContactOpen}
                    contact={contactDetail ?? selectedContact}
                    recordPending={!contactDetail}
                    onSuccess={() => {
                        syncFromContact() // Refresh data after edit
                    }}
                />
            </Form>
        </div>
    )
}
