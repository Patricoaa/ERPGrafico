"use client"

import { useState } from "react"
import { Copy } from "lucide-react"
import { Banner, FormStack, LabeledSelect, LabeledSwitch } from "@/components/shared"
import { Button } from "@/components/ui/button"
import type { VariantBomRow } from "../../entity-view/variantBom.entity"
import { useCopyBom } from "../../hooks/useCopyBom"

interface CopyBomPanelProps {
    template: { id: number; name: string }
    templateHasBom: boolean
    /** Variantes de la plantilla: las que tienen LdM pueden ser el origen. */
    variants: VariantBomRow[]
    targets: VariantBomRow[]
    onCopied: () => void
}

/** Copia una LdM existente a las variantes elegidas (#851). */
export function CopyBomPanel({ template, templateHasBom, variants, targets, onCopied }: CopyBomPanelProps) {
    const { copyBom, isCopying } = useCopyBom(template.id)
    const [chosenSource, setSource] = useState("")
    const [replace, setReplace] = useState(false)

    const onlyTarget = targets.length === 1 ? targets[0].id : null
    const sources = [
        ...(templateHasBom ? [{ value: String(template.id), label: `Plantilla: ${template.name}` }] : []),
        ...variants
            .filter((v) => v.bom && v.id !== onlyTarget)
            .map((v) => ({ value: String(v.id), label: v.name })),
    ]
    if (sources.length === 0) {
        return <Banner tone="info">Cuando la plantilla u otra variante tenga una LdM, podrá copiarla aquí.</Banner>
    }

    const source = sources.some((s) => s.value === chosenSource) ? chosenSource : sources[0].value
    const destinations = targets.filter((v) => String(v.id) !== source)
    const withBom = destinations.filter((v) => v.bom).length
    const pending = replace ? destinations.length : destinations.length - withBom

    return (
        <FormStack>
            <LabeledSelect label="Copiar LdM desde" value={source} onChange={setSource} options={sources} />
            {withBom > 0 && (
                <LabeledSwitch
                    label="Reemplazar la LdM vigente"
                    description={replace
                        ? "La LdM actual quedará guardada como no vigente"
                        : `${withBom === 1 ? "1 variante ya tiene LdM y no cambiará" : `${withBom} variantes ya tienen LdM y no cambiarán`}`}
                    checked={replace}
                    onCheckedChange={setReplace}
                />
            )}
            <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={isCopying || pending === 0}
                onClick={() => copyBom(
                    {
                        variant_ids: destinations.map((v) => v.id),
                        source_variant: source === String(template.id) ? null : Number(source),
                        replace: replace && withBom > 0,
                    },
                    { onSuccess: () => { setReplace(false); onCopied() } },
                )}
            >
                <Copy className="mr-2 h-3.5 w-3.5" />
                {isCopying ? "Copiando…" : pending === 1 ? "Copiar a 1 variante" : `Copiar a ${pending} variantes`}
            </Button>
        </FormStack>
    )
}
