"use client"

import type { FieldValues, Path, UseFormReturn } from "react-hook-form"

import { AccountSelector } from "@/components/selectors/AccountSelector"
import { Section } from "@/components/shared"
import { FormField } from "@/components/ui/form"

interface AccountRowProps<TFormValues extends FieldValues> {
    form: UseFormReturn<TFormValues>
    name: Path<TFormValues>
    label: string
    accountType: string | string[]
}

/** Mapeo contable como fila de `Section`: el título es la etiqueta y el selector va en `control`. */
export function AccountRow<TFormValues extends FieldValues>({ form, name, label, accountType }: AccountRowProps<TFormValues>) {
    return (
        <FormField
            control={form.control}
            name={name}
            render={({ field, fieldState }) => (
                <Section.Row
                    stackControl
                    title={label}
                    control={(
                        <div className="w-full min-w-0 @md:w-80">
                            <AccountSelector
                                variant="inline"
                                ariaLabel={label}
                                value={field.value as string}
                                onChange={(val) => field.onChange(val)}
                                accountType={accountType}
                            />
                            {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                        </div>
                    )}
                />
            )}
        />
    )
}
