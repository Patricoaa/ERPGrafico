"use client"

import { useMemo, useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Layers, Pencil, Plus, Undo2 } from "lucide-react"
import { toast } from "sonner"
import { z } from "zod"
import { SubmitButton, Banner, BaseModal, CancelButton, DataCell, FormFooter, FormStack, LabeledInput, LabeledSelect, Section } from "@/components/shared"
import { EditableCollection, type EditableErrors } from "@/components/entity-view"
import { Button } from "@/components/ui/button"
import { errorEnvelope, showApiError } from "@/lib/errors"
import type { Product } from "@/types/entities"
import { existingVariantEditable } from "../../entity-view/existingVariant.editable"
import type { ExistingVariantRow } from "../../entity-view/existingVariant.entity"
import { useAttributes } from "../../hooks/useAttributes"
import { MAX_VARIANTS, attributesInUse, autoVariantName, combinationKey, describeValues, hasNewValue, initialPlan, isCorrected, planVariants, saveRows, type NewVariant, type SaveVariantRow, type VariantAttribute, type VariantDraft } from "../../utils/variantDraft"
import { AttributeValueSelector } from "./AttributeValueSelector"
import { ConversionSummary } from "./ConversionSummary"
import { VariantDraftTable } from "./VariantDraftTable"

const variantSetSchema = z.object({
    picked: z.array(z.object({
        attribute: z.number(),
        values: z.array(z.number()).min(1, "Elige al menos un valor"),
        needsCurrent: z.boolean(),
        current: z.number().nullable(),
    }).refine((p) => !p.needsCurrent || p.current !== null, { path: ["current"], message: "Elige el valor de las variantes actuales" }))
        .min(1, "Agrega un atributo"),
    names: z.record(z.string(), z.string().max(255, "Máximo 255 caracteres")),
    /** Casillas que alguien tocó; el resto usa el valor propuesto. */
    choices: z.record(z.string(), z.boolean()),
    corrections: z.record(z.string(), z.array(z.number())),
    // Solo al convertir. Vacío: el nombre del producto.
    templateName: z.string().max(255, "Máximo 255 caracteres"),
})
type VariantSetValues = z.infer<typeof variantSetSchema>
type Picked = VariantSetValues["picked"]

interface VariantSetModalProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    templateName: string
    /** Variantes de la plantilla, archivadas incluidas. */
    variants: Product[]
    /** Las que ya se eligieron en un producto que aún no se guarda. */
    pending?: NewVariant[]
    /** Guarda la lista revisada; si falla, el modal muestra el error y sigue abierto. */
    onSave: (rows: SaveVariantRow[], templateName: string) => Promise<void>
    /** Abre con los atributos de esta variante listos para corregir. */
    correctingId?: number | null
    /**
     * Convierte un producto existente (ADR-0241): `variants` trae solo ese producto, sin valores, y su
     * fila es la primera de la lista guardada.
     */
    converting?: boolean
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const valueIds = (v: Product) => (v.attribute_values_data ?? []).map((av) => av.id)

/** Las variantes de un producto en un solo lugar: crear, convertir, agregar, restaurar y corregir (#851). */
export function VariantSetModal(props: VariantSetModalProps) {
    const { attributes, isLoading } = useAttributes()
    // Se monta al abrir y con el catálogo cargado: así parte siempre de las variantes actuales.
    return props.open && !isLoading ? <VariantSetEditor {...props} attributes={attributes} /> : null
}

function VariantSetEditor({ open, onOpenChange, templateName: productName, variants, pending = [], onSave, correctingId = null, converting = false, attributes }: VariantSetModalProps & { attributes: VariantAttribute[] }) {
    const { createAttributeValue } = useAttributes()
    const [start] = useState((): VariantSetValues => {
        const target = variants.find((v) => v.id === correctingId)
        return {
            ...initialPlan({ attributes, variants, pending }),
            corrections: target ? { [String(target.id)]: valueIds(target) } : {},
            templateName: "",
        }
    })
    const form = useForm<VariantSetValues>({ resolver: zodResolver(variantSetSchema), defaultValues: start })
    const { errors, isSubmitting } = form.formState
    const picked = useWatch({ control: form.control, name: "picked" })
    const names = useWatch({ control: form.control, name: "names" })
    const choices = useWatch({ control: form.control, name: "choices" })
    const corrections = useWatch({ control: form.control, name: "corrections" })
    const typedTemplateName = useWatch({ control: form.control, name: "templateName" })
    const templateName = typedTemplateName.trim() || productName
    const [serverErrors, setServerErrors] = useState<EditableErrors>({})
    const [listError, setListError] = useState<string | null>(null)

    const active = useMemo(() => (converting ? [] : variants.filter((v) => v.is_active !== false)), [converting, variants])
    const inUse = useMemo(() => new Set(attributesInUse(active)), [active])
    const lockedValues = useMemo(() => new Set(active.flatMap((v) => corrections[String(v.id)] ?? valueIds(v))), [active, corrections])
    const plan = useMemo(() => planVariants({ attributes, picked, variants, templateName, corrections }), [attributes, picked, variants, templateName, corrections])
    const isSelected = (d: VariantDraft) => choices[d.key] ?? hasNewValue(d, picked, start.picked)
    const drafts = plan.drafts.filter(isSelected)
    const created = drafts.filter((d) => !d.restores).length
    const restored = drafts.length - created
    const overRoom = plan.combinations > MAX_VARIANTS || created > plan.room
    // Los atributos agregados piden un valor para las variantes que ya existen.
    const incomplete = picked.some((p) => p.values.length === 0 || (p.needsCurrent && p.current === null))
    const canSave = !overRoom && !incomplete && plan.conflicts.size === 0 && (drafts.length > 0 || plan.updates.length > 0)

    const currentValues = converting && picked.length > 0 && !incomplete ? describeValues(attributes, picked.flatMap((p) => p.current ?? [])) : null
    const currentDraft: VariantDraft | null = currentValues && {
        key: combinationKey(currentValues.map((v) => v.id)), values: currentValues, name: autoVariantName(templateName, currentValues), restores: false, current: true,
    }

    const change = (next: Partial<VariantSetValues>) => {
        setServerErrors({})
        setListError(null)
        for (const [name, value] of Object.entries(next)) {
            form.setValue(name as keyof VariantSetValues, value, { shouldDirty: true, shouldValidate: form.formState.isSubmitted })
        }
    }
    const setPicked = (next: Picked) => change({
        // Al convertir, el producto es siempre una de las combinaciones: mientras no se diga otra, la primera.
        picked: converting ? next.map((p) => ({ ...p, current: p.current !== null && p.values.includes(p.current) ? p.current : p.values[0] ?? null })) : next,
    })
    const update = (attribute: number, patch: Partial<Picked[number]>) =>
        setPicked(form.getValues("picked").map((p) => (p.attribute === attribute ? { ...p, ...patch } : p)))
    const setCorrection = (id: number, values: number[] | undefined) => {
        const { [String(id)]: _previous, ...rest } = form.getValues("corrections")
        change({ corrections: values ? { ...rest, [String(id)]: values } : rest })
    }

    const createValue = async (attribute: number, value: string) => {
        try {
            const { id } = await createAttributeValue({ attribute, value })
            const current = form.getValues("picked").find((p) => p.attribute === attribute)
            // Al corregir, el valor nuevo es para elegirlo en la fila, no para crear combinaciones con él.
            if (current && correctingId === null) update(attribute, { values: [...current.values, id] })
            toast.success(`Valor «${value}» creado`)
        } catch (error) {
            showApiError(error, "No se pudo crear el valor")
        }
    }

    /** El servidor numera los errores según las filas enviadas: primero las actuales, después las nuevas. */
    const showErrors = (error: unknown, sent: VariantDraft[]) => {
        const rows: EditableErrors = {}
        const rest: string[] = []
        let shown = false
        for (const [path, detail] of Object.entries(errorEnvelope(error)?.details ?? {})) {
            const message = String(Array.isArray(detail) ? detail[0] : detail)
            const index = Number(/^variants\.(\d+)/.exec(path)?.[1] ?? NaN)
            const draft = sent[index - plan.updates.length]
            const existing = plan.updates[index]
            if (draft) rows[draft.key] = { name: message }
            else if (converting && path === "variants.0.name" && currentDraft) rows[currentDraft.key] = { name: message }
            else if (converting && path === "template_name") form.setError("templateName", { message })
            else if (!converting && existing) rows[String(existing.id)] = { [firstAttribute]: message }
            else if (path.startsWith("variants")) rest.push(message)
            else continue
            shown = true
        }
        setServerErrors(rows)
        setListError(rest.length > 0 ? [...new Set(rest)].join(" ") : null)
        if (!shown) showApiError(error, converting ? "No se pudo convertir el producto" : "No se pudieron guardar las variantes")
    }

    const submit = form.handleSubmit(async (data) => {
        setServerErrors({})
        setListError(null)
        try {
            const rows = saveRows(plan, drafts, data.names)
            const currentName = currentDraft && data.names[currentDraft.key]?.trim()
            await onSave(currentName && currentName !== currentDraft.name ? rows.map((row, i) => (i === 0 ? { ...row, name: currentName } : row)) : rows, templateName)
            onOpenChange(false)
        } catch (error) {
            showErrors(error, drafts)
        }
    })

    const usedAttributes = useMemo(() => attributes.filter((a) => inUse.has(a.id)), [attributes, inUse])
    const firstAttribute = String(usedAttributes[0]?.id ?? "")
    const existingDefinition = useMemo(() => existingVariantEditable(usedAttributes), [usedAttributes])
    const existingRows = active.map((v): ExistingVariantRow => {
        const values = describeValues(attributes, plan.updates.find((u) => u.id === v.id)?.values ?? valueIds(v))
        const own = new Set(corrections[String(v.id)] ?? valueIds(v))
        return {
            id: v.id,
            name: v.variant_display_name || autoVariantName(templateName, values),
            values: Object.fromEntries(usedAttributes.flatMap((a) => {
                const value = a.values?.find((option) => own.has(option.id))
                return value ? [[String(a.id), value.id]] : []
            })),
            correcting: corrections[String(v.id)] !== undefined,
            corrected: isCorrected(v, corrections),
        }
    })
    const existingErrors: EditableErrors = { ...serverErrors }
    for (const id of plan.conflicts) existingErrors[String(id)] = { [firstAttribute]: "Otra variante ya usa esta combinación" }

    const available = attributes.filter((a) => !picked.some((p) => p.attribute === a.id))
    const nameErrors: EditableErrors = { ...serverErrors }
    for (const [key, error] of Object.entries(errors.names ?? {})) {
        if (error && typeof error === "object" && "message" in error) nameErrors[key] = { name: String(error.message) }
    }
    const steps = [
        created > 0 && `crear ${count(created, "variante", "variantes")}`,
        restored > 0 && `restaurar ${count(restored, "variante", "variantes")}`,
        plan.corrected > 0 && `corregir ${count(plan.corrected, "variante", "variantes")}`,
    ].filter((step): step is string => !!step)
    const sentence = steps.join(" y ")
    const action = converting
        ? created > 0 ? `Convertir y ${sentence}` : "Convertir producto"
        : sentence ? sentence[0].toLocaleUpperCase("es") + sentence.slice(1) : "Guardar cambios"
    const [title, description] = converting
        ? ["Convertir en producto con variantes", "El producto actual será una de las variantes. Conserva su stock, SKU, códigos, LdM e historial."]
        : correctingId !== null
            ? ["Corregir atributos", "Cambia los valores de la variante. Conserva su SKU, precio, stock y LdM."]
            : [active.length > 0 ? "Agregar variantes" : "Crear variantes", "Elige valores y revisa cada combinación antes de crearla."]

    const newSection = plan.drafts.length > 0 && (
        <FormStack key="new">
            <Section.Header
                title="Por crear"
                count={drafts.length}
                description="El nombre se arma con el producto y sus atributos. Escribe encima para fijar otro."
            />
            <VariantDraftTable
                label="Variantes por crear"
                drafts={plan.drafts}
                names={names}
                onNamesChange={(next) => change({ names: next })}
                selection={{ isSelected, onChange: (key, selected) => change({ choices: { ...choices, [key]: selected } }) }}
                rowActions={converting ? (d) => (
                    <Button type="button" variant="ghost" size="sm" disabled={isSubmitting}
                        onClick={() => setPicked(picked.map((p) => ({ ...p, current: d.values.find((v) => p.values.includes(v.id))?.id ?? p.current })))}>
                        Es el producto actual
                    </Button>
                ) : undefined}
                errors={nameErrors}
                disabled={isSubmitting}
            />
        </FormStack>
    )
    const existingSection = active.length > 0 && usedAttributes.length > 0 && (
        <FormStack key="existing">
            <Section.Header title="Ya existen" count={active.length} />
            <EditableCollection
                definition={existingDefinition}
                rows={existingRows}
                value={existingRows.map((r) => ({ key: String(r.id), values: {}, textValues: Object.fromEntries(Object.entries(r.values).map(([a, v]) => [a, String(v)])) }))}
                onChange={(next) => next.forEach((row, i) => {
                    const { id, values } = existingRows[i]
                    if (usedAttributes.some((a) => row.textValues?.[String(a.id)] !== String(values[String(a.id)]))) {
                        setCorrection(id, usedAttributes.flatMap((a) => Number(row.textValues?.[String(a.id)]) || []))
                    }
                })}
                errors={existingErrors}
                label="Variantes que ya existen"
                disabled={isSubmitting}
                rowActions={(r) => (r.correcting
                    ? <DataCell.Action icon={Undo2} title={`Deshacer la corrección de ${r.name}`} disabled={isSubmitting} onClick={() => setCorrection(r.id, undefined)} />
                    : <DataCell.Action icon={Pencil} title={`Corregir atributos de ${r.name}`} disabled={isSubmitting} onClick={() => setCorrection(r.id, Object.values(r.values))} />)}
            />
        </FormStack>
    )

    return (
        <BaseModal
            asDialog
            open={open}
            onOpenChange={onOpenChange}
            size="xl"
            icon={Layers}
            title={title}
            description={description}
            hideScrollArea
            contentClassName="grid grid-cols-[minmax(0,1fr)] border-y border-border overflow-y-auto md:grid-cols-[20rem_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)] md:overflow-hidden"
            footer={
                <FormFooter
                    actions={
                        <>
                            <CancelButton onClick={() => onOpenChange(false)} disabled={isSubmitting} />
                            <SubmitButton type="button" onClick={() => void submit()} disabled={!canSave || isSubmitting} loading={isSubmitting}>
                                {action}
                            </SubmitButton>
                        </>
                    }
                />
            }
        >
            <div className="border-b border-border p-5 md:overflow-y-auto md:border-b-0 md:border-r">
                <FormStack level="sections">
                    {converting && (
                        <LabeledInput
                            label="Plantilla"
                            aria-label="Nombre de la plantilla"
                            hint="Agrupa las variantes. Vacío: el nombre actual del producto."
                            placeholder={productName}
                            error={errors.templateName?.message}
                            disabled={isSubmitting}
                            {...form.register("templateName")}
                        />
                    )}
                    {picked.map((p, i) => {
                        const attribute = attributes.find((a) => a.id === p.attribute)
                        if (!attribute) return null
                        return (
                            <FormStack key={p.attribute}>
                                <AttributeValueSelector
                                    attribute={attribute}
                                    selected={p.values}
                                    locked={lockedValues}
                                    onChange={(values) => update(p.attribute, { values })}
                                    onCreate={(value) => void createValue(p.attribute, value)}
                                    onRemove={inUse.has(p.attribute) ? undefined : () => setPicked(picked.filter((other) => other !== p))}
                                    error={errors.picked?.[i]?.values?.message}
                                    disabled={isSubmitting}
                                />
                                {p.needsCurrent && !converting && (
                                    <LabeledSelect
                                        label={active.length === 1 ? "La variante actual es" : `Las ${active.length} actuales son`}
                                        options={(attribute.values ?? []).map((v) => ({ value: String(v.id), label: v.value }))}
                                        value={p.current === null ? "" : String(p.current)}
                                        onChange={(value) => update(p.attribute, { current: Number(value) })}
                                        placeholder="Elegir…"
                                        error={errors.picked?.[i]?.current?.message}
                                        disabled={isSubmitting}
                                    />
                                )}
                            </FormStack>
                        )
                    })}
                    {available.length > 0 && (
                        <div className="space-y-2">
                            <p className="text-xs text-muted-foreground">{picked.length > 0 ? "Agregar otro atributo" : "Elige qué distingue a las variantes"}</p>
                            <div className="flex flex-wrap gap-1.5">
                                {available.map((a) => (
                                    <Button key={a.id} type="button" variant="outline" size="sm" disabled={isSubmitting}
                                        onClick={() => setPicked([...picked, { attribute: a.id, values: [], needsCurrent: converting || active.length > 0, current: null }])}>
                                        <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden />{a.name}
                                    </Button>
                                ))}
                            </div>
                        </div>
                    )}
                    {attributes.length === 0 && <Section.Note>No hay atributos creados. Créalos en Inventario, en la sección Atributos.</Section.Note>}
                </FormStack>
            </div>

            <div className="space-y-6 p-5 md:overflow-y-auto">
                {listError && <Banner tone="destructive">{listError}</Banner>}
                {overRoom && (
                    <Banner tone="warning" title={`Son demasiadas: caben ${Math.max(plan.room, 0)} más`}>
                        Un producto admite hasta {MAX_VARIANTS} variantes, archivadas incluidas. Quita valores o combinaciones.
                    </Banner>
                )}
                {currentDraft && (
                    <FormStack>
                        <Section.Header title="Producto actual" description="Elige otra fila de «Por crear» si es otra versión." />
                        <VariantDraftTable label="Producto actual" drafts={[currentDraft]} names={names} onNamesChange={(next) => change({ names: next })} errors={nameErrors} disabled={isSubmitting} />
                    </FormStack>
                )}
                {correctingId !== null ? [existingSection, newSection] : [newSection, existingSection]}
                {!currentDraft && !newSection && !existingSection && !overRoom && (
                    <p className="py-10 text-center text-sm text-muted-foreground">Elige al menos un valor de cada atributo para ver las combinaciones.</p>
                )}
                {currentDraft && (
                    <FormStack>
                        <ConversionSummary productName={productName} templateName={templateName} variantName={names[currentDraft.key]?.trim() || currentDraft.name} created={created} />
                    </FormStack>
                )}
            </div>
        </BaseModal>
    )
}
