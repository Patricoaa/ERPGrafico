"use client"

import React, { useEffect, useCallback, useState } from "react"
import Image from "next/image"
import { useForm, type Resolver, type Control } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"
import { useCompanySettings } from "@/features/settings"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Form, FormField } from "@/components/ui/form"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import {Loader2, Building2, RefreshCw, Palette, Mail, Phone, MapPin, Globe, Upload, Pencil} from "lucide-react"
import ContactDrawer from "@/features/contacts"
import { AutoSaveStatusBadge, DataCell, LabeledInput, LabeledSelect, FadeIn, SkeletonShell, FormSplitLayout, SkeletonPresets } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { formatRUT } from "@/lib/utils/format"
import { cn } from "@/lib/utils"
import { useAutoSaveForm } from "@/hooks/useAutoSaveForm"
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard"

import { resolveMediaUrl } from "@/lib/media-url"
import { type CompanySettings } from "@/features/settings/types"
import { contactsApi, useContact } from "@/features/contacts"

import {companySchema, type CompanyFormValues } from "./CompanySettingsView.schema"
import { type Contact } from "@/features/contacts"

export function CompanySettingsView({ activeTab }: { activeTab: string }) {
    const { settings, isLoading, updateSettings } = useCompanySettings()

    const [syncing, setSyncing] = useState(false)
    const [contacts, setContacts] = useState<Contact[]>([])
    const [uploadingLogo, setUploadingLogo] = useState(false)
    const [isEditContactOpen, setIsEditContactOpen] = useState(false)
    const fileInputRef = React.useRef<HTMLInputElement>(null)

    const form = useForm<CompanyFormValues>({
        resolver: zodResolver(companySchema) as unknown as Resolver<CompanyFormValues>,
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
        <div className="max-w-6xl mx-auto flex flex-col flex-1 min-h-0 space-y-6">
            <div className="flex justify-end">
                <AutoSaveStatusBadge
                    status={status}
                    invalidReason={invalidReason}
                    lastSavedAt={lastSavedAt}
                    onRetry={retry}
                />
            </div>
            <Form {...form}>
                <form className="space-y-6">
                <Tabs value={activeTab} className="w-full flex-1 min-h-0 flex flex-col m-0 p-0 border-0 outline-none">
                    <FadeIn key={activeTab}>
                        <TabsContent value="general" className="flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-6">
                            <Card variant="default">
                                <CardHeader>
                                    <CardTitle className="text-lg text-primary flex items-center gap-2">
                                        <Building2 className="h-5 w-5" />
                                        Identidad Empresarial
                                    </CardTitle>
                                    <CardDescription>Configure los datos base de su empresa</CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-6">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <FormField
                                            control={form.control as unknown as Control<CompanyFormValues>}
                                            name="contact"
                                            render={({ field, fieldState }) => (
                                                <div className="col-span-2 space-y-2">
                                                    <div className="flex gap-2 items-center">
                                                        <div className="flex-1">
                                                            <LabeledSelect
                                                                label="Sincronizar con Contacto"
                                                                value={field.value?.toString() || "none"}
                                                                onChange={(v: string) => {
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
                                                                error={fieldState.error?.message}
                                                                options={[
                                                                    { value: "none", label: "Sin contacto vinculado" },
                                                                    ...contacts.map((c) => ({
                                                                        value: c.id.toString(),
                                                                        label: `${c.name} (${c.tax_id})`
                                                                    }))
                                                                ]}
                                                            />
                                                        </div>

                                                        {isLinked && (
                                                            <DataCell.Action
                                                                action="edit"
                                                                title="Editar ficha de contacto"
                                                                onClick={() => setIsEditContactOpen(true)}
                                                            />
                                                        )}

                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="icon"
                                                            className="h-[52px] w-[52px] shadow-card"
                                                            onClick={() => syncFromContact()}
                                                            disabled={syncing || !isLinked}
                                                            title="Sincronizar datos"
                                                        >
                                                            <RefreshCw className={`h-5 w-5 ${syncing ? 'animate-spin' : ''}`} />
                                                        </Button>
                                                    </div>
                                                    <p className="text-3xs text-muted-foreground pl-1">
                                                        {isLinked
                                                            ? "Los datos legales están sincronizados desde el contacto vinculado."
                                                            : "Vincule un contacto para sincronizar razón social, RUT y dirección."}
                                                    </p>
                                                </div>
                                            )}
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <FormField
                                            control={form.control as unknown as Control<CompanyFormValues>}
                                            name="trade_name"
                                            render={({ field }) => (
                                                <LabeledInput
                                                    label="Nombre de Fantasía"
                                                    placeholder="Ej: Mi Tienda"
                                                    {...field}
                                                />
                                            )}
                                        />
                                        <FormField
                                            control={form.control as unknown as Control<CompanyFormValues>}
                                            name="business_activity"
                                            render={({ field }) => (
                                                <LabeledInput
                                                    label="Giro / Actividad"
                                                    placeholder="Ej: Venta de repuestos"
                                                    {...field}
                                                />
                                            )}
                                        />
                                    </div>

                                    <div className={cn("grid grid-cols-1 md:grid-cols-2 gap-6", isLinked && "hidden")}>
                                        <FormField
                                            control={form.control as unknown as Control<CompanyFormValues>}
                                            name="name"
                                            render={({ field }) => (
                                                <LabeledInput
                                                    label="Razón Social"
                                                    placeholder="Ej: Mi Empresa S.A."
                                                    {...field}
                                                />
                                            )}
                                        />
                                        <FormField
                                            control={form.control as unknown as Control<CompanyFormValues>}
                                            name="tax_id"
                                            render={({ field }) => (
                                                <LabeledInput
                                                    label="RUT / Tax ID"
                                                    placeholder="12.345.678-9"
                                                    className="font-mono"
                                                    onChange={(e) => field.onChange(formatRUT(e.target.value))}
                                                    value={field.value}
                                                />
                                            )}
                                        />
                                    </div>

                                    <div className={cn("grid grid-cols-1 md:grid-cols-2 gap-6", isLinked && "hidden")}>
                                        <FormField
                                            control={form.control as unknown as Control<CompanyFormValues>}
                                            name="email"
                                            render={({ field }) => (
                                                <LabeledInput
                                                    label={
                                                        <span className="flex items-center gap-1">
                                                            <Mail className="h-3 w-3" /> Email de Contacto
                                                        </span>
                                                    }
                                                    type="email"
                                                    {...field}
                                                />
                                            )}
                                        />
                                        <FormField
                                            control={form.control as unknown as Control<CompanyFormValues>}
                                            name="phone"
                                            render={({ field }) => (
                                                <LabeledInput
                                                    label={
                                                        <span className="flex items-center gap-1">
                                                            <Phone className="h-3 w-3" /> Teléfono
                                                        </span>
                                                    }
                                                    {...field}
                                                />
                                            )}
                                        />
                                    </div>

                                    <div className={cn(isLinked && "hidden")}>
                                        <FormField
                                            control={form.control as unknown as Control<CompanyFormValues>}
                                            name="address"
                                            render={({ field }) => (
                                                <LabeledInput
                                                    as="textarea"
                                                    label={
                                                        <span className="flex items-center gap-1">
                                                            <MapPin className="h-3 w-3" /> Dirección
                                                        </span>
                                                    }
                                                    rows={3}
                                                    {...field}
                                                />
                                            )}
                                        />
                                    </div>

                                    <FormField
                                        control={form.control as unknown as Control<CompanyFormValues>}
                                        name="website"
                                        render={({ field }) => (
                                            <LabeledInput
                                                label={
                                                    <span className="flex items-center gap-1">
                                                        <Globe className="h-3 w-3" /> Sitio Web
                                                    </span>
                                                }
                                                placeholder="https://..."
                                                {...field}
                                            />
                                        )}
                                    />
                                </CardContent>
                            </Card>
                        </TabsContent>

                        <TabsContent value="branding" className="flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-6">
                            <Card variant="default">
                                <CardHeader>
                                    <CardTitle className="text-lg text-primary flex items-center gap-2">
                                        <Palette className="h-5 w-5" />
                                        Identidad Visual
                                    </CardTitle>
                                    <CardDescription>Personalice el aspecto de sus documentos y sistema</CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-8">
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
                                </CardContent>
                            </Card>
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
