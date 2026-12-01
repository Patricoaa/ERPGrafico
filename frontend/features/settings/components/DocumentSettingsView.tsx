"use client"

import { useCallback, useEffect, useMemo } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { BookOpen, Building, FileText, Grid3x3, Palette } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Form, FormField } from "@/components/ui/form"
import { AutoSaveStatusBadge, ChoiceCard, ChoiceGroup, LabeledInput, LabeledSelect, Skeleton, SkeletonShell } from "@/components/shared"
import { useAutoSaveForm } from "@/hooks/useAutoSaveForm"
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard"
import { useCompanySettings } from "../hooks/useCompanySettings"
import { useDocumentPreview, useDocumentSettings } from "../hooks/useDocumentSettings"
import type { DocumentPaperSize, DocumentTemplate } from "../types"
import { documentSettingsSchema, TERMS_MAX, type DocumentSettingsFormValues } from "./DocumentSettingsView.schema"

const TEMPLATES: { value: DocumentTemplate; title: string; description: string; icon: typeof FileText }[] = [
    { value: "sobria", title: "Sobria", description: "Solo negro y filetes finos. Neutra para cualquier documento.", icon: FileText },
    { value: "corporativa", title: "Corporativa", description: "Banda y tablas con el color de marca de la empresa.", icon: Building },
    { value: "clasica", title: "Clásica", description: "Letra con serifa, membrete centrado y versalitas.", icon: BookOpen },
    { value: "tecnica", title: "Técnica", description: "Grilla completa y cifras monoespaciadas, alto contraste.", icon: Grid3x3 },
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
        if (settings) form.reset(settings)
    }, [settings, form])

    const onSave = useCallback(async (data: DocumentSettingsFormValues) => {
        await updateSettings(data)
    }, [updateSettings])

    const { status, invalidReason, lastSavedAt, retry } = useAutoSaveForm({ form, onSave, enabled: !!settings })
    useUnsavedChangesGuard(status)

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

    if (isLoading && !settings) return <SkeletonShell isLoading ariaLabel="Cargando configuración de documentos" />

    return (
        <div className="max-w-6xl mx-auto w-full space-y-6">
            <div className="flex justify-end">
                <AutoSaveStatusBadge status={status} invalidReason={invalidReason} lastSavedAt={lastSavedAt} onRetry={retry} />
            </div>
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
                <Card variant="default">
                    <CardHeader>
                        <CardTitle className="text-lg text-primary flex items-center gap-2">
                            <FileText className="h-5 w-5" />
                            Documentos
                        </CardTitle>
                        <CardDescription>Aspecto de las órdenes, comprobantes e informes en PDF</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Form {...form}>
                            <form className="space-y-6" onSubmit={(e) => e.preventDefault()}>
                                <FormField
                                    control={form.control}
                                    name="template"
                                    render={({ field }) => (
                                        <ChoiceGroup label="Plantilla" columns="grid-cols-1 sm:grid-cols-2">
                                            {TEMPLATES.map((option) => (
                                                <ChoiceCard
                                                    key={option.value}
                                                    variant="light"
                                                    selected={field.value === option.value}
                                                    onSelect={() => field.onChange(option.value)}
                                                    title={option.title}
                                                    description={option.description}
                                                    icon={option.icon}
                                                />
                                            ))}
                                        </ChoiceGroup>
                                    )}
                                />
                                {template === "corporativa" && (
                                    <p className="flex items-center gap-2 text-xs text-muted-foreground">
                                        <Palette className="h-3.5 w-3.5" />
                                        {brandColor
                                            ? "Usa el color de marca definido en Identidad Visual."
                                            : "Sin color de marca en Identidad Visual: se usa un azul por defecto."}
                                    </p>
                                )}
                                <FormField
                                    control={form.control}
                                    name="paper_size"
                                    render={({ field, fieldState }) => (
                                        <LabeledSelect
                                            label="Tamaño de papel"
                                            options={PAPER_SIZES}
                                            value={field.value}
                                            onChange={field.onChange}
                                            error={fieldState.error?.message}
                                            hint="El ticket del POS sigue en 80 mm."
                                        />
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="footer_text"
                                    render={({ field, fieldState }) => (
                                        <LabeledInput
                                            as="textarea"
                                            rows={3}
                                            label="Texto del pie"
                                            placeholder="Datos de transferencia, horario de atención…"
                                            error={fieldState.error?.message}
                                            hint={`Aparece en todas las páginas. ${field.value.length}/300`}
                                            {...field}
                                        />
                                    )}
                                />
                                <div className="space-y-4 border-t border-border pt-6">
                                    <div>
                                        <p className="text-sm font-medium">Textos fijos</p>
                                        <p className="text-xs text-muted-foreground">
                                            Texto plano que se imprime al final de cada documento. La OV y la OC guardan una copia al confirmarse: cambiarlo aquí no altera lo ya acordado.
                                        </p>
                                    </div>
                                    {TERMS.map((terms) => (
                                        <FormField
                                            key={terms.name}
                                            control={form.control}
                                            name={terms.name}
                                            render={({ field, fieldState }) => (
                                                <LabeledInput
                                                    as="textarea"
                                                    rows={3}
                                                    label={terms.label}
                                                    placeholder={terms.placeholder}
                                                    error={fieldState.error?.message}
                                                    hint={`${field.value.length}/${TERMS_MAX}`}
                                                    {...field}
                                                />
                                            )}
                                        />
                                    ))}
                                </div>
                            </form>
                        </Form>
                    </CardContent>
                </Card>

                <Card variant="default" className="flex flex-col">
                    <CardHeader>
                        <CardTitle className="text-base">Vista previa</CardTitle>
                        <CardDescription>Orden de venta de ejemplo con los valores actuales</CardDescription>
                    </CardHeader>
                    <CardContent className="flex-1">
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
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}
