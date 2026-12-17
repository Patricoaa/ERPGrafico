"use client"

import { DatePicker, LabeledContainer } from "@/components/shared"

interface ConfigDateSectionProps {
    label: string
    date?: Date
    onDateChange: (date?: Date) => void
    disabled?: boolean
}

/** A planning date of the fabrication configuration, framed like its sibling fields. */
export function ConfigDateSection({ label, date, onDateChange, disabled }: ConfigDateSectionProps) {
    return (
        <LabeledContainer label={label} disabled={disabled}>
            <DatePicker date={date} onDateChange={onDateChange} disabled={disabled} className="w-full" />
        </LabeledContainer>
    )
}
