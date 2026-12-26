"use client"

import { useCallback, useEffect, useMemo } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { FileText, Palette } from "lucide-react"
import { Form, FormField } from "@/components/ui/form"
import { Skeleton, SkeletonShell, useSettingsSaveStatus, Section } from "@/components/shared"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useAutoSaveForm, zodValidate } from "@/hooks/useAutoSaveForm"
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard"
import { useCompanySettings } from "../hooks/useCompanySettings"
import { useDocumentPreview, useDocumentSettings } from "../hooks/useDocumentSettings"
import type { DocumentPaperSize, DocumentTemplate } from "../types"
import { documentSettingsSchema, TERMS_MAX, type DocumentSettingsFormValues } from "./DocumentSettingsView.schema"

const TEMPLATES: { value: DocumentTemplate; title: string; description: string }[] = [
    { value: "sobria", title: "Sobria", description: "Solo negro y filetes finos. Neutra para cualquier documento." },
    { value: "corporativa", title: "Corporativa", description: "Banda y tablas con el color de marca de la empresa." },
    { value: "clasica", title: "Clásica", description: "Letra con serifa, membrete centrado y versalitas." },
    { value: "tecnica", title: "Técnica", description: "Grilla completa y cifras monoespaciadas, alto contraste." },
]

const PAPER_SIZES: { value: DocumentPaperSize; label: string }[] = [
    { value: "letter", label: "Carta (216 × 279 mm)" },
    { value: "a4", label: "A4 (210 × 297 mm)" },
    { value: "legal", label: "Oficio (216 × 330 mm)" },
]

const TERMS: { name: "sale_order_terms" | "purchase_order_terms" | "work_order_terms"; label: string; placeholder: string }[] = [
    { name: "sale_order_terms", label: "Condiciones comerciales (orden de venta)", placeholder: "Validez, plazos de entrega, forma de pago…" },
    { name: "purchase_order_terms", label: "Condiciones de compra (orden de compra)", placeholder: "Facturación, horario de recepción, despacho…" },
    { name: "work_order_terms", label: "Instrucciones de planta (orden de trabajo)", placeholder: "Controles de calidad, normas de seguridad…" },
]

/**
 * Configuración Global → Empresa → Documentos (ADR-0169 §5). La empresa elige una plantilla
 * completa, el papel y el texto del pie; la vista previa muestra una OV de ejemplo con los
 * valores del formulario antes de que se guarden.
 */
export function DocumentSettingsView() {
    const { settings, isLoading, updateSettings } = useDocumentSettings()
    const { settings: company } = useCompanySettings()

    const form = useForm<DocumentSettingsFormValues>({
        resolver: zodResolver(documentSettingsSchema),
        defaultValues: {
            template: "sobria", paper_size: "letter", footer_text: "",
            sale_order_terms: "", purchase_order_terms: "", work_order_terms: "",
        },
    })

    useEffect(() => {
        if (settings) form.reset(settings, { keepDirtyValues: true })
    }, [settings, form])

    const onSave = useCallback(async (data: DocumentSettingsFormValues) => {
        await updateSettings(data)
    }, [updateSettings])

    const { status, invalidReason, lastSavedAt, retry } = useAutoSaveForm({ form, onSave, enabled: !!settings, validate: zodValidate(documentSettingsSchema) })
    useUnsavedChangesGuard(status)
    useSettingsSaveStatus({ status, invalidReason, lastSavedAt, retry })

    const [template, paperSize, footerText, saleTerms] = form.watch(["template", "paper_size", "footer_text", "sale_order_terms"])
    const brandColor = company?.brand_color ?? ""
    // La OV de ejemplo muestra el texto fijo de la OV; los de OC y OT no cambian su aspecto.
    const previewPayload = useMemo(
        () => (settings ? {
            ...settings, template, paper_size: paperSize, footer_text: footerText, sale_order_terms: saleTerms, brand_color: brandColor,
        } : null),
        [settings, template, paperSize, footerText, saleTerms, brandColor],
    )
    const preview = useDocumentPreview(previewPayload)

    return (
        <SkeletonShell isLoading={isLoading && !settings} ariaLabel="Cargando configuración de documentos">
            <div className="w-full">
                <div data-testid="documents-layout" className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
                    <Section title="Documentos" description="Aspecto de las órdenes, comprobantes e informes en PDF" icon={FileText}>
                        <Form {...form}>
                            <form onSubmit={(e) => e.preventDefault()}>
                                <FormField
                                    control={form.control}
                                    name="template"
                                    render={({ field }) => (
                                        <Section.Row
                                            stackControl
                                            title="Plantilla"
                                            description={TEMPLATES.find((option) => option.value === field.value)?.description}
                                            control={(
                                                <ToggleGroup
                                                    type="single"
                                                    variant="segmented"
                                                    value={field.value}
                                                    onValueChange={(next) => { if (next) field.onChange(next) }}
                                                    aria-label="Plantilla"
                                                    className="w-fit"
                                                >
                                                    {TEMPLATES.map((option) => (
                                                        <ToggleGroupItem key={option.value} value={option.value} size="sm">{option.title}</ToggleGroupItem>
                                                    ))}
                                                </ToggleGroup>
                                            )}
                                        />
                                    )}
                                />
                                {template === "corporativa" && (
                                    <Section.Row
                                        title="Color corporativo"
                                        description={brandColor ? "Usa el color de marca definido en Identidad Visual." : "Sin color de marca: se usa un azul por defecto."}
                                        leading={<Palette className="h-3.5 w-3.5 text-muted-foreground" />}
                                    />
                                )}
                                <FormField
                                    control={form.control}
                                    name="paper_size"
                                    render={({ field, fieldState }) => (
                                        <Section.Row
                                            title="Tamaño de papel"
                                            description="El ticket del POS sigue en 80 mm."
                                            control={(
                                                <div className="w-52">
                                                    <Select value={field.value} onValueChange={field.onChange}>
                                                        <SelectTrigger aria-label="Tamaño de papel" className="h-control-md w-full bg-transparent"><SelectValue /></SelectTrigger>
                                                        <SelectContent position="popper" align="start" className="w-[var(--radix-select-trigger-width)]">
                                                            {PAPER_SIZES.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
                                                        </SelectContent>
                                                    </Select>
                                                    {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                                </div>
                                            )}
                                        />
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="footer_text"
                                    render={({ field, fieldState }) => (
                                        <Section.Row
                                            stackControl
                                            title="Texto del pie"
                                            description={`Aparece en todas las páginas. ${field.value.length}/300`}
                                            control={(
                                                <div className="w-full @md:w-72">
                                                    <Textarea rows={3} aria-label="Texto del pie" placeholder="Datos de transferencia, horario de atención…" className="resize-y" {...field} />
                                                    {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                                </div>
                                            )}
                                        />
                                    )}
                                />
                                {TERMS.map((terms) => (
                                    <FormField
                                        key={terms.name}
                                        control={form.control}
                                        name={terms.name}
                                        render={({ field, fieldState }) => (
                                            <Section.Row
                                                stackControl
                                                title={terms.label}
                                                description={`Texto fijo. ${field.value.length}/${TERMS_MAX}`}
                                                control={(
                                                    <div className="w-full @md:w-72">
                                                        <Textarea rows={3} aria-label={terms.label} placeholder={terms.placeholder} className="resize-y" {...field} />
                                                        {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                                    </div>
                                                )}
                                            />
                                        )}
                                    />
                                ))}
                            </form>
                        </Form>
                    </Section>

                    <Section className="lg:sticky lg:top-0" title="Vista previa" description="Orden de venta de ejemplo con los valores actuales" icon={FileText}>
                        <div className="h-[70vh] min-h-[28rem] w-full">
                            {preview.isError ? (
                                <p className="text-sm text-muted-foreground">No se pudo generar la vista previa.</p>
                            ) : preview.url ? (
                                <iframe
                                    src={`${preview.url}#toolbar=0&view=FitH`}
                                    title="Vista previa del documento"
                                    className="h-full w-full rounded-md border border-border bg-muted"
                                />
                            ) : (
                                <Skeleton className="h-full w-full rounded-md" aria-label="Generando vista previa" />
                            )}
                        </div>
                    </Section>
                </div>
            </div>
        </SkeletonShell>
    )
}
