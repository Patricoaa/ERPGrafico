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
import { DataCell, LabeledInput, FadeIn, SkeletonShell, useSettingsSaveStatus, FormStack, Section } from "@/components/shared"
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
    name: "name" | "tax_id" | "address" | "email" | "phone" | "trade_name" | "business_activity" | "website"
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
                                                            <SelectTrigger aria-label="Contacto vinculado" className="h-control-md min-w-0 flex-1">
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
                            <FormStack level="sections">
                                <div className="space-y-4">
                                    <p className="text-3xs font-bold uppercase text-muted-foreground">Logo de la Empresa</p>
                                    <div className="flex flex-col md:flex-row gap-6 items-start">
                                        <div
                                            className="h-32 w-32 rounded-md border-2 border-dashed flex items-center justify-center bg-muted/30 overflow-hidden relative group shadow-inner cursor-pointer hover:bg-muted/50 transition-colors"
                                            onClick={() => !settings?.logo && fileInputRef.current?.click()}
                                        >
                                            {uploadingLogo ? (
                                                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                                            ) : settings?.logo ? (
                                                <div className="relative w-full h-full">
                                                    <Image
                                                        src={resolveMediaUrl(settings.logo) || ""}
                                                        alt="Logo"
                                                        fill
                                                        className="object-contain p-2"
                                                    />
                                                    <div className="absolute inset-0 bg-overlay/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                                                        <Button
                                                            type="button"
                                                            variant="secondary"
                                                            size="sm"
                                                            className="h-control-sm px-2 text-3xs font-medium"
                                                            onClick={(e) => {
                                                                e.stopPropagation()
                                                                fileInputRef.current?.click()
                                                            }}
                                                        >
                                                            <Pencil className="h-3 w-3 mr-1" />
                                                            Cambiar
                                                        </Button>
                                                        <DataCell.Action
                                                            action="delete"
                                                            title="Eliminar logo"
                                                            onClick={(e) => {
                                                                e.stopPropagation()
                                                                handleRemoveLogo()
                                                            }}
                                                        />
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="text-center p-2 text-muted-foreground">
                                                    <Upload className="h-8 w-8 mx-auto mb-1 opacity-50" />
                                                    <span className="text-3xs font-bold uppercase tracking-tight">Subir Logo</span>
                                                </div>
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
                                        <div className="flex-1 space-y-4 w-full">
                                            <FormField
                                                control={form.control as unknown as Control<CompanyFormValues>}
                                                name="logo_url"
                                                render={({ field }) => (
                                                    <LabeledInput
                                                        label="O utilizar URL externa"
                                                        placeholder="https://..."
                                                        {...field}
                                                    />
                                                )}
                                            />
                                            <p className="text-2xs text-muted-foreground italic">
                                                Se recomienda usar una imagen con fondo transparente (PNG)
                                                y dimensiones equilibradas.
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <p className="text-3xs font-bold uppercase text-muted-foreground">Color de marca</p>
                                    <FormField
                                        control={form.control as unknown as Control<CompanyFormValues>}
                                        name="brand_color"
                                        render={({ field, fieldState }) => (
                                            <div className="flex items-end gap-3 max-w-sm">
                                                <input
                                                    type="color"
                                                    aria-label="Elegir color de marca"
                                                    value={field.value || "#1d4ed8"}
                                                    onChange={(e) => field.onChange(e.target.value)}
                                                    className="h-control-lg w-12 shrink-0 cursor-pointer rounded-md border border-input bg-background p-1"
                                                />
                                                <LabeledInput
                                                    label="Hexadecimal"
                                                    placeholder="#1D4ED8"
                                                    maxLength={7}
                                                    error={fieldState.error?.message}
                                                    containerClassName="flex-1"
                                                    {...field}
                                                />
                                            </div>
                                        )}
                                    />
                                    <p className="text-2xs text-muted-foreground italic">
                                        Lo usa la plantilla Corporativa de los documentos impresos. Vacío: azul por defecto.
                                    </p>
                                </div>
                            </FormStack>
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
