"use client"

import React, { useEffect, useCallback, useState } from "react"
import Image from "next/image"
import { useForm, type Control, type Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"
import { useCompanySettings } from "../hooks/useCompanySettings"
import { Form, FormField } from "@/components/ui/form"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { Loader2, Upload, Pencil } from "lucide-react"
import { DataCell, FadeIn, SkeletonShell, useSettingsSaveStatus, Section } from "@/components/shared"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { AdvancedContactSelector } from "@/components/selectors/AdvancedContactSelector"
import { formatRUT } from "@/lib/utils/format"
import { cn } from "@/lib/utils"
import { useAutoSaveForm, zodValidate } from "@/hooks/useAutoSaveForm"
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard"

import { resolveMediaUrl } from "@/lib/media-url"
import { type CompanySettings } from "@/features/settings/types"

import {companySchema, type CompanyFormValues } from "./CompanySettingsView.schema"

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
    const { settings, isLoading, updateSettings, getLinkedContact } = useCompanySettings()

    const [uploadingLogo, setUploadingLogo] = useState(false)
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
            }, { keepDirtyValues: true })
        }
    }, [settings, form])

    const onSave = useCallback(async (data: CompanyFormValues) => {
        // `logo` llega como URL y el servidor solo acepta un archivo: se sube y se borra aparte.
        const { logo: _logo, ...fields } = data
        await updateSettings(fields as unknown as Partial<CompanySettings>)
    }, [updateSettings])

    const { status, invalidReason, lastSavedAt, retry } = useAutoSaveForm({ form, onSave, enabled: true, validate: zodValidate(companySchema) })

    useSettingsSaveStatus({ status, invalidReason, lastSavedAt, retry })

    useUnsavedChangesGuard(status)

    // El servidor copia estos datos al guardar; traerlos aquí evita mostrar los anteriores si se desvincula antes de recargar.
    const fillFromContact = useCallback(async (id: number) => {
        try {
            const contact = await getLinkedContact(id)

            form.setValue("name", contact.name || "", { shouldDirty: true, shouldValidate: true })
            form.setValue("tax_id", contact.tax_id || "", { shouldDirty: true, shouldValidate: true })
            form.setValue("email", contact.email || "", { shouldDirty: true, shouldValidate: true })
            form.setValue("phone", contact.phone || "", { shouldDirty: true, shouldValidate: true })
            form.setValue("address", contact.address || "", { shouldDirty: true, shouldValidate: true })
        } catch (error) {
            console.error("Error syncing contact:", error)
        }
    }, [form, getLinkedContact])

    const linkedContactId = form.watch("contact")
    const isLinked = !!linkedContactId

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
        <SkeletonShell isLoading={isLoading && !settings} ariaLabel="Cargando configuración de la empresa">
            <div className="w-full flex flex-col flex-1 min-h-0 space-y-6">
                <Form {...form}>
                    <form className="space-y-6">
                    <Tabs value={activeTab} className="w-full flex-1 min-h-0 flex flex-col m-0 p-0 border-0 outline-none">
                        <FadeIn key={activeTab}>
                            <TabsContent value="general" className="mt-0 outline-none flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-6">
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
                                                        <AdvancedContactSelector
                                                            variant="inline"
                                                            ariaLabel="Contacto vinculado"
                                                            placeholder="Sin contacto vinculado"
                                                            clearable
                                                            value={field.value}
                                                            onChange={(v) => {
                                                                const val = v ? Number(v) : null
                                                                field.onChange(val)

                                                                if (val) {
                                                                    fillFromContact(val)
                                                                } else {
                                                                    // Clear fields if unlinking
                                                                    form.setValue("name", "", { shouldDirty: true })
                                                                    form.setValue("tax_id", "", { shouldDirty: true })
                                                                    form.setValue("email", "", { shouldDirty: true })
                                                                    form.setValue("phone", "", { shouldDirty: true })
                                                                    form.setValue("address", "", { shouldDirty: true })
                                                                }
                                                            }}
                                                        />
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

                            <TabsContent value="branding" className="mt-0 outline-none flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-6">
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
                </Form>
            </div>
        </SkeletonShell>
    )
}
