"use client"

import { useState } from "react"
import { Controller, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Tags } from "lucide-react"
import { z } from "zod"
import { SubmitButton, Banner, BaseModal, CancelButton, FormFooter, FormStack, LabeledSelect } from "@/components/shared"
import { errorEnvelope, showApiError } from "@/lib/errors"
import type { Product } from "@/types/entities"
import { useAttributes } from "../../hooks/useAttributes"
import type { SaveVariantRow } from "../../utils/variantDraft"

const schema = z.object({ values: z.array(z.object({ attribute: z.number(), value: z.string().min(1, "Elige un valor") })) })

interface VariantAttributesModalProps {
    /** Variante que se corrige; `null` cierra el modal. */
    variant: Product | null
    onClose: () => void
    onSave: (rows: SaveVariantRow[]) => Promise<void>
}

/** Corrige los valores de una variante existente (ADR-0239). */
export function VariantAttributesModal({ variant, onClose, onSave }: VariantAttributesModalProps) {
    return variant ? <VariantAttributesEditor key={variant.id} variant={variant} onClose={onClose} onSave={onSave} /> : null
}

function VariantAttributesEditor({ variant, onClose, onSave }: VariantAttributesModalProps & { variant: Product }) {
    const { attributes } = useAttributes()
    const own = variant.attribute_values_data ?? []
    const form = useForm<z.infer<typeof schema>>({
        resolver: zodResolver(schema),
        defaultValues: { values: own.map((av) => ({ attribute: av.attribute, value: String(av.id) })) },
    })
    const { isSubmitting, isDirty } = form.formState
    const [listError, setListError] = useState<string | null>(null)

    const submit = form.handleSubmit(async ({ values }) => {
        setListError(null)
        try {
            await onSave([{ id: variant.id, values: values.map((v) => Number(v.value)) }])
            onClose()
        } catch (error) {
            const detail = Object.entries(errorEnvelope(error)?.details ?? {}).find(([path]) => path.startsWith("variants"))?.[1]
            if (detail) setListError(String(Array.isArray(detail) ? detail[0] : detail))
            else showApiError(error, "No se pudo corregir la variante")
        }
    })

    return (
        <BaseModal
            open
            onOpenChange={(open) => !open && onClose()}
            size="sm"
            icon={Tags}
            title="Corregir atributos"
            description={variant.name}
            footer={
                <FormFooter
                    actions={
                        <>
                            <CancelButton onClick={onClose} disabled={isSubmitting} />
                            <SubmitButton type="button" onClick={() => void submit()} disabled={!isDirty || isSubmitting} loading={isSubmitting}>Guardar</SubmitButton>
                        </>
                    }
                />
            }
        >
            <FormStack>
                {own.map((av, i) => (
                    <Controller
                        key={av.attribute}
                        control={form.control}
                        name={`values.${i}.value`}
                        render={({ field, fieldState }) => (
                            <LabeledSelect
                                label={av.attribute_name}
                                options={(attributes.find((a) => a.id === av.attribute)?.values ?? [av]).map((v) => ({ value: String(v.id), label: v.value }))}
                                value={field.value}
                                onChange={field.onChange}
                                error={fieldState.error?.message}
                                disabled={isSubmitting}
                            />
                        )}
                    />
                ))}
                {listError && <Banner tone="destructive">{listError}</Banner>}
            </FormStack>
        </BaseModal>
    )
}
