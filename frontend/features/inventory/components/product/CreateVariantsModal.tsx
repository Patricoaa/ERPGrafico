"use client"

import { useMemo, useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Layers, X } from "lucide-react"
import { toast } from "sonner"
import { z } from "zod"
import { SubmitButton, Banner, BaseModal, CancelButton, DataCell, FormFooter, FormGrid, FormStack, LabeledInput, LabeledSelect, MultiSelectTagInput, Section } from "@/components/shared"
import type { EditableErrors } from "@/components/entity-view"
import { Button } from "@/components/ui/button"
import { errorEnvelope, showApiError } from "@/lib/errors"
import type { Product } from "@/types/entities"
import { useAttributes } from "../../hooks/useAttributes"
import { MAX_VARIANTS, autoVariantName, describeValues, initialPlan, planVariants, saveRows, type NewVariant, type SaveVariantRow, type VariantAttribute, type VariantDraft } from "../../utils/variantDraft"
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
    removed: z.array(z.string()),
    // Solo al convertir. Vacíos: el nombre del producto y el automático.
    templateName: z.string().max(255, "Máximo 255 caracteres"),
    currentName: z.string().max(255, "Máximo 255 caracteres"),
})
type VariantSetValues = z.infer<typeof variantSetSchema>

interface CreateVariantsModalProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    templateName: string
    /** Variantes de la plantilla, archivadas incluidas. */
    variants: Product[]
    /** Las que ya se eligieron en un producto que aún no se guarda. */
    pending?: NewVariant[]
    /** Guarda la lista revisada; si falla, el modal muestra el error y sigue abierto. */
    onSave: (rows: SaveVariantRow[], templateName: string) => Promise<void>
    /**
     * Convierte un producto existente (ADR-0241): `variants` trae solo ese producto, sin valores, y su
     * fila es la primera de la lista guardada.
     */
    converting?: boolean
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Crea variantes desde una lista revisada: elegir valores, corregir nombres y quitar combinaciones (#851). */
export function CreateVariantsModal(props: CreateVariantsModalProps) {
    const { attributes, isLoading } = useAttributes()
    // Se monta al abrir y con el catálogo cargado: así parte siempre de las variantes actuales.
    return props.open && !isLoading ? <VariantSetEditor {...props} attributes={attributes} /> : null
}

function VariantSetEditor({ open, onOpenChange, templateName: productName, variants, pending = [], onSave, converting = false, attributes }: CreateVariantsModalProps & { attributes: VariantAttribute[] }) {
    const { createAttributeValue } = useAttributes()
    const [start] = useState(() => ({ ...initialPlan({ attributes, variants, pending, templateName: productName }), templateName: "", currentName: "" }))
    const form = useForm<VariantSetValues>({ resolver: zodResolver(variantSetSchema), defaultValues: start })
    const { errors, isSubmitting } = form.formState
    const picked = useWatch({ control: form.control, name: "picked" })
    const names = useWatch({ control: form.control, name: "names" })
    const removed = useWatch({ control: form.control, name: "removed" })
    const typedTemplateName = useWatch({ control: form.control, name: "templateName" })
    const typedCurrentName = useWatch({ control: form.control, name: "currentName" })
    const templateName = typedTemplateName.trim() || productName
    const [serverErrors, setServerErrors] = useState<EditableErrors>({})
    const [listError, setListError] = useState<string | null>(null)

    const activeCount = variants.filter((v) => v.is_active !== false).length
    const locked = useMemo(() => new Set(activeCount > 0 ? start.picked.map((p) => p.attribute) : []), [activeCount, start])
    const plan = useMemo(() => planVariants({ attributes, picked, variants, templateName }), [attributes, picked, variants, templateName])
    const drafts = plan.drafts.filter((d) => !removed.includes(d.key))
    const hidden = plan.drafts.length - drafts.length
    const created = drafts.filter((d) => !d.restores).length
    const restored = drafts.length - created
    const overRoom = plan.combinations > MAX_VARIANTS || created > plan.room
    const canSave = !overRoom && (drafts.length > 0 || plan.updates.length > 0)

    const clearServerErrors = () => { setServerErrors({}); setListError(null) }
    const setPicked = (next: VariantSetValues["picked"]) => {
        clearServerErrors()
        form.setValue("picked", next, { shouldDirty: true, shouldValidate: form.formState.isSubmitted })
    }
    const update = (attribute: number, change: Partial<VariantSetValues["picked"][number]>) =>
        setPicked(form.getValues("picked").map((p) => (p.attribute === attribute ? { ...p, ...change } : p)))

    const createValue = async (attribute: number, value: string) => {
        try {
            const { id } = await createAttributeValue({ attribute, value })
            const current = form.getValues("picked").find((p) => p.attribute === attribute)
            if (current) update(attribute, { values: [...current.values, id] })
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
            const index = /^variants\.(\d+)/.exec(path)?.[1]
            const draft = index === undefined ? undefined : sent[Number(index) - plan.updates.length]
            if (draft) rows[draft.key] = { name: message }
            else if (converting && path === "variants.0.name") form.setError("currentName", { message })
            else if (converting && path === "template_name") form.setError("templateName", { message })
            else if (path.startsWith("variants")) rest.push(message)
            else continue
            shown = true
        }
        setServerErrors(rows)
        setListError(rest.length > 0 ? [...new Set(rest)].join(" ") : null)
        if (!shown) showApiError(error, converting ? "No se pudo convertir el producto" : "No se pudieron guardar las variantes")
    }

    const submit = form.handleSubmit(async (data) => {
        clearServerErrors()
        try {
            const rows = saveRows(plan, drafts, data.names)
            const currentName = data.currentName.trim()
            await onSave(converting && currentName ? rows.map((row, i) => (i === 0 ? { ...row, name: currentName } : row)) : rows, templateName)
            onOpenChange(false)
        } catch (error) {
            showErrors(error, drafts)
        }
    })

    const available = attributes.filter((a) => !picked.some((p) => p.attribute === a.id))
    const nameErrors: EditableErrors = { ...serverErrors }
    for (const [key, error] of Object.entries(errors.names ?? {})) {
        if (error && typeof error === "object" && "message" in error) nameErrors[key] = { name: String(error.message) }
    }
    const currentValues = converting && picked.length > 0 && picked.every((p) => p.current !== null) ? describeValues(attributes, picked.flatMap((p) => p.current ?? [])) : null
    const currentAutoName = currentValues && autoVariantName(templateName, currentValues)
    const action = converting
        ? created > 0 ? `Convertir y crear ${count(created, "variante", "variantes")}` : "Convertir producto"
        : created > 0 ? `Crear ${count(created, "variante", "variantes")}` : restored > 0 ? `Restaurar ${count(restored, "variante", "variantes")}` : "Guardar cambios"

    return (
        <BaseModal
            asDialog
            open={open}
            onOpenChange={onOpenChange}
            size="xl"
            icon={Layers}
            title={converting ? "Convertir en producto con variantes" : activeCount > 0 ? "Agregar variantes" : "Crear variantes"}
            description={converting ? "Indica qué versión es el producto actual y qué otras quieres crear." : "Elige los valores y revisa cada combinación antes de crearla."}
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
            <FormStack level="sections">
                <FormStack>
                    <Section.Header title="Atributos" />
                    {picked.map((p, i) => {
                        const attribute = attributes.find((a) => a.id === p.attribute)
                        if (!attribute) return null
                        const options = (attribute.values ?? []).map((v) => ({ value: String(v.id), label: v.value }))
                        const error = errors.picked?.[i]
                        return (
                            <FormGrid key={p.attribute}>
                                <FormGrid.Item span={p.needsCurrent ? 2 : 3}>
                                    <MultiSelectTagInput
                                        label={attribute.name}
                                        placeholder="Buscar o crear un valor…"
                                        options={options}
                                        value={p.values.map(String)}
                                        onChange={(next) => update(p.attribute, { values: next.map(Number) })}
                                        onCreateOption={(value) => void createValue(p.attribute, value)}
                                        error={error?.values?.message}
                                        disabled={isSubmitting}
                                    />
                                </FormGrid.Item>
                                {p.needsCurrent && (
                                    <FormGrid.Item span={1}>
                                        <LabeledSelect
                                            label={converting ? "El producto actual es" : activeCount === 1 ? "La variante actual es" : `Las ${activeCount} actuales son`}
                                            options={options}
                                            value={p.current === null ? "" : String(p.current)}
                                            onChange={(value) => update(p.attribute, {
                                                current: Number(value),
                                                // Al convertir, el valor del producto es también uno de los elegidos.
                                                ...(converting && !p.values.includes(Number(value)) ? { values: [...p.values, Number(value)] } : {}),
                                            })}
                                            placeholder="Elegir…"
                                            error={error?.current?.message}
                                            disabled={isSubmitting}
                                        />
                                    </FormGrid.Item>
                                )}
                                {!locked.has(p.attribute) && (
                                    <FormGrid.Item span={1}>
                                        <DataCell.Action icon={X} title={`Quitar ${attribute.name}`} onClick={() => setPicked(picked.filter((other) => other !== p))} disabled={isSubmitting} />
                                    </FormGrid.Item>
                                )}
                            </FormGrid>
                        )
                    })}
                    {available.length > 0 && (
                        <LabeledSelect
                            label={picked.length > 0 ? "Agregar otro atributo" : "Agregar un atributo"}
                            options={available.map((a) => ({ value: String(a.id), label: a.name }))}
                            value=""
                            onChange={(id) => id && setPicked([...picked, { attribute: Number(id), values: [], needsCurrent: activeCount > 0, current: null }])}
                            placeholder="Papel, tamaño, terminación…"
                            error={errors.picked?.message ?? errors.picked?.root?.message}
                            disabled={isSubmitting}
                        />
                    )}
                    {attributes.length === 0 && <Section.Note>No hay atributos creados. Créalos en Inventario, en la sección Atributos.</Section.Note>}
                </FormStack>

                {converting && (
                    <FormStack>
                        <Section.Header title="Nombres" />
                        <FormGrid>
                            <FormGrid.Item span={2}>
                                <LabeledInput
                                    label="Plantilla"
                                    aria-label="Nombre de la plantilla"
                                    hint="Agrupa las variantes. Vacío: el nombre actual del producto."
                                    placeholder={productName}
                                    error={errors.templateName?.message}
                                    disabled={isSubmitting}
                                    {...form.register("templateName")}
                                />
                            </FormGrid.Item>
                            <FormGrid.Item span={2}>
                                <LabeledInput
                                    label="Producto actual"
                                    aria-label="Nombre del producto actual"
                                    hint="Vacío: plantilla y atributos."
                                    placeholder={currentAutoName ?? "Elige primero sus atributos"}
                                    error={errors.currentName?.message}
                                    disabled={isSubmitting}
                                    {...form.register("currentName")}
                                />
                            </FormGrid.Item>
                        </FormGrid>
                    </FormStack>
                )}

                {listError && <Banner tone="destructive">{listError}</Banner>}
                {overRoom && (
                    <Banner tone="warning" title={`Son demasiadas: caben ${Math.max(plan.room, 0)} más`}>
                        Un producto admite hasta {MAX_VARIANTS} variantes, archivadas incluidas. Quita valores o combinaciones.
                    </Banner>
                )}

                {plan.combinations > 0 && plan.combinations <= MAX_VARIANTS && (
                    <FormStack>
                        <Section.Header
                            title="Variantes por crear"
                            count={drafts.length}
                            description={!converting && plan.existing > 0 ? `${count(plan.existing, "combinación ya existe y no cambia", "combinaciones ya existen y no cambian")}.` : undefined}
                            actions={hidden > 0 ? (
                                <Button type="button" variant="ghost" size="sm" onClick={() => form.setValue("removed", [], { shouldDirty: true })} disabled={isSubmitting}>
                                    {`Incluir ${count(hidden, "combinación omitida", "combinaciones omitidas")}`}
                                </Button>
                            ) : undefined}
                        />
                        <VariantDraftTable
                            drafts={drafts}
                            names={names}
                            onNamesChange={(next) => { clearServerErrors(); form.setValue("names", next, { shouldDirty: true, shouldValidate: form.formState.isSubmitted }) }}
                            onRemove={(key) => { clearServerErrors(); form.setValue("removed", [...removed, key], { shouldDirty: true }) }}
                            errors={nameErrors}
                            disabled={isSubmitting}
                            emptyText="No hay combinaciones nuevas. Agrega un valor o incluye las omitidas."
                        />
                    </FormStack>
                )}

                {converting && (
                    <FormStack>
                        <ConversionSummary productName={productName} templateName={templateName} variantName={typedCurrentName.trim() || currentAutoName} created={created} />
                    </FormStack>
                )}
            </FormStack>
        </BaseModal>
    )
}
