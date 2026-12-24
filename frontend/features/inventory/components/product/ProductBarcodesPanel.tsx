"use client"

import { useState } from "react"
import { useFieldArray, useFormContext, useWatch } from "react-hook-form"
import { Barcode, Download, Plus, Trash2 } from "lucide-react"
import { FormField } from "@/components/ui/form"
import { Button } from "@/components/ui/button"
import { FormStack, LabeledInput, Section } from "@/components/shared"
import { BarcodeModal } from "../BarcodeModal"
import { downloadBarcodePng } from "../barcodeImage"
import { type ProductBarcodesFormValues } from "./schema"

/** Códigos de barras de un producto (ADR-0221). Lee y escribe `barcodes` del formulario que lo contiene. */
export function ProductBarcodesPanel({ disabled }: { disabled?: boolean }) {
    const form = useFormContext<ProductBarcodesFormValues>()
    const { fields, append, remove } = useFieldArray({ control: form.control, name: "barcodes" })
    const barcodes = useWatch({ control: form.control, name: "barcodes" })
    const [generatorRow, setGeneratorRow] = useState<number | null>(null)
    // El backend rechaza la lista con un solo mensaje (código repetido o de otro producto).
    const listError = form.formState.errors.barcodes
    const listMessage = listError?.message ?? listError?.root?.message

    return (
        <FormStack>
            <Section.Header
                title="Códigos de barras"
                icon={Barcode}
                actions={
                    <Section.Action
                        text="Agregar código"
                        icon={Plus}
                        variant="outline"
                        onClick={() => append({ code: "", description: "" })}
                        disabled={disabled}
                    />
                }
            />
            {fields.length === 0 && (
                <p className="text-sm text-muted-foreground">Sin códigos. El POS también reconoce el código interno.</p>
            )}
            {fields.map((row, index) => (
                <div key={row.id} className="flex items-start gap-2">
                    <FormField
                        control={form.control}
                        name={`barcodes.${index}.code`}
                        render={({ field, fieldState }) => (
                            <LabeledInput
                                {...field}
                                label="Código"
                                placeholder="Escanea o escribe"
                                // El lector termina en Enter: no debe enviar el formulario.
                                onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault() }}
                                className="font-mono"
                                containerClassName="flex-[2] min-w-0"
                                error={fieldState.error?.message}
                                disabled={disabled}
                            />
                        )}
                    />
                    <FormField
                        control={form.control}
                        name={`barcodes.${index}.description`}
                        render={({ field }) => (
                            <LabeledInput
                                {...field}
                                label="Descripción"
                                placeholder="Opcional"
                                containerClassName="flex-1 min-w-0"
                                disabled={disabled}
                            />
                        )}
                    />
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="self-center"
                        aria-label={`Generar el código ${index + 1}`}
                        onClick={() => setGeneratorRow(index)}
                        disabled={disabled}
                    >
                        <Barcode className="h-4 w-4 text-primary" />
                    </Button>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="self-center"
                        aria-label={`Descargar el código ${index + 1}`}
                        onClick={() => downloadBarcodePng(barcodes[index].code.trim())}
                        disabled={!barcodes[index]?.code.trim()}
                    >
                        <Download className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="self-center"
                        aria-label={`Quitar el código ${index + 1}`}
                        onClick={() => remove(index)}
                        disabled={disabled}
                    >
                        <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                </div>
            ))}
            {listMessage && <p role="alert" className="text-sm text-destructive">{listMessage}</p>}
            <BarcodeModal
                open={generatorRow !== null}
                onOpenChange={(open) => { if (!open) setGeneratorRow(null) }}
                initialValue={generatorRow === null ? "" : form.getValues(`barcodes.${generatorRow}.code`)}
                onApply={(value) => {
                    if (generatorRow !== null) form.setValue(`barcodes.${generatorRow}.code`, value, { shouldDirty: true, shouldValidate: true })
                }}
            />
        </FormStack>
    )
}
