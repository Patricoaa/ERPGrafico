"use client"

/** Design files of a work order that doesn't exist yet: from this device or from Nextcloud. */

import { AttachmentField, AttachmentList, uploadValues, uploadedFiles, type ManufacturingData } from "@/components/shared"
import { NextcloudFilePickerModal } from "@/components/selectors"
import { useNextcloudStatus } from "@/hooks/useNextcloud"

interface NewDesignFilesSectionProps {
    value: ManufacturingData
    onChange: (next: ManufacturingData) => void
}

export function NewDesignFilesSection({ value, onChange }: NewDesignFilesSectionProps) {
    const { enabled: nextcloudEnabled } = useNextcloudStatus()
    const refs = value.design_refs ?? []

    return (
        <div className="space-y-2">
            <AttachmentList
                attachments={value.existing_design_files.map((name, index) => ({ id: index, name }))}
                density="compact"
                hideWhenEmpty
                label="Archivos de diseño guardados"
                onRemove={(row) => onChange({ ...value, existing_design_files: value.existing_design_files.filter((_, i) => i !== Number(row.id)) })}
            />
            <AttachmentField
                label="Archivos de diseño"
                multiple
                sources={["upload", "nextcloud"]}
                value={[...uploadValues(value.design_files), ...refs]}
                onChange={(next) => onChange({ ...value, design_files: uploadedFiles(next), design_refs: next.filter((item) => item.kind === "nextcloud") })}
                nextcloudEnabled={nextcloudEnabled}
                renderNextcloudPicker={(args) => <NextcloudFilePickerModal {...args} />}
            />
        </div>
    )
}
