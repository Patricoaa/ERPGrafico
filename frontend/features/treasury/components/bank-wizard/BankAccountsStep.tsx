"use client"

import { Landmark, Plus, Trash2 } from "lucide-react"
import { useFieldArray, useFormContext } from "react-hook-form"
import { FormGrid, FormStack, LabeledInput, LabeledSelect, MultiSelectTagInput, Section } from "@/components/shared"
import { AccountSelector } from "@/components/selectors/AccountSelector"
import { FormField } from "@/components/ui/form"
import { CASH_POOL_CODE_PREFIX } from "../../lib/cashPool"
import { CURRENCY_OPTIONS, EMPTY_ACCOUNT, TENDER_OPTIONS, type BankWizardValues } from "./schema"

export function BankAccountsStep() {
    const { control } = useFormContext<BankWizardValues>()
    const { fields, append, remove } = useFieldArray({ control, name: "accounts" })

    return (
        <FormStack>
            <Section.Header
                title="Cuentas corrientes"
                icon={Landmark}
                count={fields.length}
                description="Opcional. Por cada cuenta puedes habilitar transferencias, chequera y tarjeta de débito."
                actions={<Section.Action text="Agregar cuenta corriente" icon={Plus} variant="outline" onClick={() => append(EMPTY_ACCOUNT)} />}
            />
            {fields.map((item, i) => (
                <FormStack key={item.id}>
                    <Section.Header
                        as="h3"
                        spaced
                        title={`Cuenta ${i + 1}`}
                        actions={<Section.Action text="Quitar" icon={Trash2} onClick={() => remove(i)} />}
                    />
                    <FormGrid>
                        <FormGrid.Item span={2}>
                            <FormField
                                control={control}
                                name={`accounts.${i}.name`}
                                render={({ field, fieldState }) => (
                                    <LabeledInput {...field} label="Nombre de la cuenta" required placeholder="Ej: BCI Corriente" error={fieldState.error?.message} />
                                )}
                            />
                        </FormGrid.Item>
                        <FormGrid.Item span={2}>
                            <FormField
                                control={control}
                                name={`accounts.${i}.accountNumber`}
                                render={({ field, fieldState }) => (
                                    <LabeledInput {...field} label="N° de cuenta" required placeholder="00123456" error={fieldState.error?.message} />
                                )}
                            />
                        </FormGrid.Item>
                        <FormGrid.Item span={2}>
                            <FormField
                                control={control}
                                name={`accounts.${i}.currency`}
                                render={({ field }) => (
                                    <LabeledSelect label="Moneda" required value={field.value} onChange={field.onChange} options={CURRENCY_OPTIONS} />
                                )}
                            />
                        </FormGrid.Item>
                        <FormGrid.Item span={2}>
                            <FormField
                                control={control}
                                name={`accounts.${i}.accountId`}
                                render={({ field, fieldState }) => (
                                    <AccountSelector
                                        label="Cuenta contable"
                                        required
                                        value={field.value}
                                        onChange={(v) => field.onChange(v ?? "")}
                                        accountType="ASSET"
                                        codePrefix={CASH_POOL_CODE_PREFIX}
                                        error={fieldState.error?.message}
                                    />
                                )}
                            />
                        </FormGrid.Item>
                        <FormGrid.Item span="full">
                            <FormField
                                control={control}
                                name={`accounts.${i}.tenders`}
                                render={({ field }) => (
                                    <MultiSelectTagInput
                                        label="Formas de pago"
                                        hint="Si no eliges ninguna se habilitan las tres."
                                        options={TENDER_OPTIONS}
                                        value={field.value}
                                        onChange={field.onChange}
                                    />
                                )}
                            />
                        </FormGrid.Item>
                    </FormGrid>
                </FormStack>
            ))}
        </FormStack>
    )
}
