import { z } from "zod"

const required = (message: string) => z.string().trim().min(1, message)

const accountSchema = z.object({
    name: required("Ponle un nombre a la cuenta"),
    accountNumber: required("Falta el número de cuenta"),
    currency: z.string(),
    accountId: z.string().min(1, "Elige la cuenta contable"),
    tenders: z.array(z.string()),
})

const cardSchema = z.object({
    name: required("Ponle un nombre a la tarjeta"),
    cardNumber: required("Falta el número de tarjeta"),
    currency: z.string(),
    accountId: z.string().min(1, "Elige la cuenta de pasivo"),
    creditLimit: z.string().refine((v) => v === "" || Number(v) >= 0, "El cupo no puede ser negativo"),
})

export const bankWizardSchema = z.object({
    name: required("Falta el nombre del banco"),
    code: z.string(),
    swiftCode: z.string().max(11, "Máximo 11 caracteres"),
    accounts: z.array(accountSchema),
    cards: z.array(cardSchema),
})

export type BankWizardValues = z.infer<typeof bankWizardSchema>

export const EMPTY_BANK: BankWizardValues = { name: "", code: "", swiftCode: "", accounts: [], cards: [] }

export const EMPTY_ACCOUNT: BankWizardValues["accounts"][number] = {
    name: "", accountNumber: "", currency: "CLP", accountId: "", tenders: [],
}

export const EMPTY_CARD: BankWizardValues["cards"][number] = {
    name: "", cardNumber: "", currency: "CLP", accountId: "", creditLimit: "",
}

export const CURRENCY_OPTIONS = [
    { value: "CLP", label: "Pesos (CLP)" },
    { value: "UF", label: "UF" },
    { value: "USD", label: "Dólar (USD)" },
]

export const TENDER_OPTIONS = [
    { value: "TRANSFER", label: "Transferencias" },
    { value: "CHECK", label: "Chequera (cheques emitidos)" },
    { value: "DEBIT_CARD", label: "Tarjeta de Débito" },
]
