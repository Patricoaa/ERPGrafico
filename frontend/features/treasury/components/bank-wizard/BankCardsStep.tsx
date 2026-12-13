"use client"

import { CreditCard, Plus, Trash2 } from "lucide-react"
import { useFieldArray, useFormContext } from "react-hook-form"
import { FormGrid, FormStack, LabeledInput, LabeledSelect, Section } from "@/components/shared"
import { AccountSelector } from "@/components/selectors/AccountSelector"
import { FormField } from "@/components/ui/form"
import { CURRENCY_OPTIONS, EMPTY_CARD, type BankWizardValues } from "./schema"

export function BankCardsStep() {
    const { control } = useFormContext<BankWizardValues>()
    const { fields, append, remove } = useFieldArray({ control, name: "cards" })

    return (
        <FormStack>
            <Section.Header
                title="Tarjetas de crédito"
                icon={CreditCard}
                count={fields.length}
                description="Opcional. Tarjetas de la empresa; las de débito se habilitan en cada cuenta corriente."
                actions={<Section.Action text="Agregar tarjeta de crédito" icon={Plus} variant="outline" onClick={() => append(EMPTY_CARD)} />}
            />
            {fields.map((item, i) => (
                <FormStack key={item.id}>
                    <Section.Header
                        as="h3"
                        spaced
                        title={`Tarjeta ${i + 1}`}
                        actions={<Section.Action text="Quitar" icon={Trash2} onClick={() => remove(i)} />}
                    />
                    <FormGrid>
                        <FormGrid.Item span={2}>
                            <FormField
                                control={control}
                                name={`cards.${i}.name`}
                                render={({ field, fieldState }) => (
                                    <LabeledInput {...field} label="Nombre de la tarjeta" required placeholder="Ej: Visa Empresas BCI" error={fieldState.error?.message} />
                                )}
                            />
                        </FormGrid.Item>
                        <FormGrid.Item span={2}>
                            <FormField
                                control={control}
                                name={`cards.${i}.cardNumber`}
                                render={({ field, fieldState }) => (
                                    <LabeledInput {...field} label="N° de tarjeta" required placeholder="0000 0000 0000 0000" error={fieldState.error?.message} />
                                )}
                            />
                        </FormGrid.Item>
                        <FormGrid.Item span={2}>
                            <FormField
                                control={control}
                                name={`cards.${i}.currency`}
                                render={({ field }) => (
                                    <LabeledSelect label="Moneda" value={field.value} onChange={field.onChange} options={CURRENCY_OPTIONS} />
                                )}
                            />
                        </FormGrid.Item>
                        <FormGrid.Item span={2}>
                            <FormField
                                control={control}
                                name={`cards.${i}.creditLimit`}
                                render={({ field, fieldState }) => (
                                    <LabeledInput {...field} label="Cupo total" type="number" placeholder="5000000" error={fieldState.error?.message} />
                                )}
                            />
                        </FormGrid.Item>
                        <FormGrid.Item span="full">
                            <FormField
                                control={control}
                                name={`cards.${i}.accountId`}
                                render={({ field, fieldState }) => (
                                    <AccountSelector
                                        label="Cuenta de pasivo (tarjeta por pagar)"
                                        required
                                        value={field.value}
                                        onChange={(v) => field.onChange(v ?? "")}
                                        accountType="LIABILITY"
                                        error={fieldState.error?.message}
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
