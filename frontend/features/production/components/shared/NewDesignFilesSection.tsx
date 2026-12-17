"use client"

/** Design files of a work order that doesn't exist yet: from this device or from Nextcloud. */

import { useState } from "react"
import { AttachmentList, FormStack, uploadValues, uploadedFiles, type ManufacturingData } from "@/components/shared"
import { AttachmentSourceSelector } from "@/components/selectors"

interface NewDesignFilesSectionProps {
    value: ManufacturingData
    onChange: (next: ManufacturingData) => void
}

export function NewDesignFilesSection({ value, onChange }: NewDesignFilesSectionProps) {
    const [rejection, setRejection] = useState<string | null>(null)
    const refs = value.design_refs ?? []

    return (
        <section aria-label="Archivos de diseño">
            <FormStack>
            <h4 className="text-xs font-medium text-muted-foreground">Archivos de diseño</h4>
            <AttachmentList
                attachments={value.existing_design_files.map((name, index) => ({ id: index, name }))}
                density="compact"
                hideWhenEmpty
                label="Archivos de diseño guardados"
                onRemove={(row) => onChange({ ...value, existing_design_files: value.existing_design_files.filter((_, i) => i !== Number(row.id)) })}
            />
            <AttachmentSourceSelector
                label="Archivos de diseño"
                value={[...uploadValues(value.design_files), ...refs]}
                onChange={(next) => onChange({ ...value, design_files: uploadedFiles(next), design_refs: next.filter((item) => item.kind === "nextcloud") })}
                onRejection={setRejection}
            />
            {rejection && <p className="text-xs text-destructive">{rejection}</p>}
            </FormStack>
        </section>
    )
}
