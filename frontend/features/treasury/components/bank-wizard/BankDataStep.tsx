"use client"

import { Landmark } from "lucide-react"
import { useFormContext } from "react-hook-form"
import { FormGrid, FormStack, LabeledInput, Section } from "@/components/shared"
import { FormField } from "@/components/ui/form"
import type { BankWizardValues } from "./schema"

export function BankDataStep() {
    const { control } = useFormContext<BankWizardValues>()

    return (
        <FormStack>
            <Section.Header title="Identificación" icon={Landmark} />
            <FormField
                control={control}
                name="name"
                render={({ field, fieldState }) => (
                    <LabeledInput {...field} label="Nombre del Banco" required placeholder="Ej: Banco de Chile" error={fieldState.error?.message} />
                )}
            />
            <FormGrid>
                <FormGrid.Item span={2}>
                    <FormField
                        control={control}
                        name="code"
                        render={({ field }) => <LabeledInput {...field} label="Código (opcional)" placeholder="Ej: 001" />}
                    />
                </FormGrid.Item>
                <FormGrid.Item span={2}>
                    <FormField
                        control={control}
                        name="swiftCode"
                        render={({ field, fieldState }) => (
                            <LabeledInput {...field} label="SWIFT (opcional)" placeholder="Ej: BCHICLRM" maxLength={11} error={fieldState.error?.message} />
                        )}
                    />
                </FormGrid.Item>
            </FormGrid>
        </FormStack>
    )
}
