"use client"

import { useEffect, useId, useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { CheckCircle2, ChevronLeft, ChevronRight, ClipboardList, CreditCard, Landmark, Wallet } from "lucide-react"
import { useForm, useWatch } from "react-hook-form"
import { CancelButton, Drawer, DrawerLayout, SubmitButton, WizardStepsSidebar } from "@/components/shared"
import { Form } from "@/components/ui/form"
import { useBankOnboarding } from "../hooks/useBankOnboarding"
import { BankAccountsStep } from "./bank-wizard/BankAccountsStep"
import { BankCardsStep } from "./bank-wizard/BankCardsStep"
import { BankDataStep } from "./bank-wizard/BankDataStep"
import { BankSummaryStep } from "./bank-wizard/BankSummaryStep"
import { bankWizardSchema, EMPTY_BANK, type BankWizardValues } from "./bank-wizard/schema"

/** `fields`: what «Siguiente» validates before leaving the step. */
const STEPS = [
    { id: "bank-data", label: "Datos del banco", icon: Landmark, fields: ["name", "code", "swiftCode"], Step: BankDataStep },
    { id: "accounts", label: "Cuentas corrientes", icon: Wallet, fields: ["accounts"], Step: BankAccountsStep },
    { id: "cards", label: "Tarjetas de crédito", icon: CreditCard, fields: ["cards"], Step: BankCardsStep },
    { id: "summary", label: "Resumen", icon: ClipboardList, fields: [], Step: BankSummaryStep },
] as const

const count = (n: number, one: string, many: string) => (n === 0 ? undefined : `${n} ${n === 1 ? one : many}`)

interface BankCreationWizardProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess?: () => void
}

export function BankCreationWizard({ open, onOpenChange, onSuccess }: BankCreationWizardProps) {
    const { onboardBank, isOnboarding } = useBankOnboarding()
    const form = useForm<BankWizardValues>({ resolver: zodResolver(bankWizardSchema), defaultValues: EMPTY_BANK })
    const [step, setStep] = useState(0)
    const [railCollapsed, setRailCollapsed] = useState(false)
    const formId = useId()
    const [name, accounts, cards] = useWatch({ control: form.control, name: ["name", "accounts", "cards"] })

    // Each opening starts from scratch.
    const [wasOpen, setWasOpen] = useState(open)
    if (open !== wasOpen) {
        setWasOpen(open)
        if (open) setStep(0)
    }
    useEffect(() => {
        if (open) form.reset(EMPTY_BANK)
    }, [open, form])

    const current = STEPS[step] ?? STEPS[0]
    const isLastStep = step === STEPS.length - 1
    const busy = isOnboarding || form.formState.isSubmitting

    // Nothing is saved until here: the bank, its accounts and its cards go in one request.
    const create = form.handleSubmit(async (values) => {
        try {
            await onboardBank({
                name: values.name.trim(),
                code: values.code.trim() || undefined,
                swift_code: values.swiftCode.trim() || undefined,
                accounts: values.accounts.map((a) => ({
                    name: a.name.trim(),
                    account_number: a.accountNumber.trim(),
                    currency: a.currency,
                    account: Number(a.accountId),
                    tenders: a.tenders,
                })),
                cards: values.cards.map((c) => ({
                    name: c.name.trim(),
                    card_number: c.cardNumber.trim(),
                    currency: c.currency,
                    account: Number(c.accountId),
                    credit_limit: c.creditLimit ? Number(c.creditLimit) : null,
                })),
            })
            onSuccess?.()
            onOpenChange(false)
        } catch {
            // Error toast handled by useBankOnboarding
        }
    })

    const submit = async (event: React.FormEvent) => {
        event.preventDefault()
        if (isLastStep) return create()
        if (await form.trigger([...current.fields])) setStep(step + 1)
    }

    const details = [name?.trim() || undefined, count(accounts?.length ?? 0, "cuenta", "cuentas"), count(cards?.length ?? 0, "tarjeta", "tarjetas")]

    return (
        <Drawer
            open={open}
            onOpenChange={(value) => { if (!busy) onOpenChange(value) }}
            side="bottom"
            boundary="embedded"
            defaultSize="100%"
            resizable={false}
            fillContent
            contentClassName="p-0 flex flex-col overflow-hidden bg-card"
            icon={Landmark}
            title="Nuevo Banco"
            subtitle={
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="font-mono font-bold text-primary">
                        {String(step + 1).padStart(2, "0")} / {String(STEPS.length).padStart(2, "0")}
                    </span>
                    <span>·</span>
                    <span className="font-semibold text-foreground">{current.label}</span>
                </div>
            }
            footer={
                <div className="flex items-center justify-between w-full">
                    {step === 0 ? (
                        <CancelButton onClick={() => onOpenChange(false)} disabled={busy}>Cancelar</CancelButton>
                    ) : (
                        <CancelButton onClick={() => setStep(step - 1)} disabled={busy}>
                            <ChevronLeft className="mr-1.5 h-3.5 w-3.5" />
                            Atrás
                        </CancelButton>
                    )}
                    <SubmitButton
                        // A new element per mode: the click that reaches the last step must not submit it.
                        key={isLastStep ? "create" : "next"}
                        type="submit"
                        form={formId}
                        loading={busy}
                        disabled={busy}
                        icon={isLastStep ? CheckCircle2 : ChevronRight}
                    >
                        {isLastStep ? "Crear banco" : "Siguiente"}
                    </SubmitButton>
                </div>
            }
        >
            <DrawerLayout
                leftRailRaw
                leftRail={
                    <WizardStepsSidebar
                        title="Etapas"
                        currentStep={step + 1}
                        collapsed={railCollapsed}
                        onToggleCollapsed={() => setRailCollapsed((c) => !c)}
                        // Only back: going forward has to pass each step's validation.
                        onStepClick={(index) => { if (index <= step && !busy) setStep(index) }}
                        steps={STEPS.map((s, i) => ({
                            id: s.id,
                            label: s.label,
                            icon: s.icon,
                            detail: details[i],
                            status: i < step ? "past" : i === step ? "active" : "future",
                            disabled: i > step,
                        }))}
                    />
                }
                leftRailWidth={railCollapsed ? "w-14" : "w-64"}
                noPadding
            >
                <Form {...form}>
                    <form id={formId} onSubmit={submit} noValidate className="flex-1 min-h-0 overflow-y-auto p-6">
                        <div className="mx-auto w-full max-w-3xl">
                            <current.Step />
                        </div>
                    </form>
                </Form>
            </DrawerLayout>
        </Drawer>
    )
}
