"use client"

/**
 * NoteStep_Payment
 *
 * Unified payment step for both sales and purchase note wizards.
 *
 * The available methods follow the wizard mode (sales or purchases), minus the ones that cannot
 * move money in the note's direction.
 *
 * Replaces:
 *  - features/billing/components/checkout/Step4_Payment.tsx
 *  - features/purchasing/components/notes/PurchaseNoteWizardSteps.tsx Step4_Payment
 */

import { CheckCircle2 } from 'lucide-react'
import { PaymentMethodSelector, type PaymentData } from '@/features/treasury'
import type { NoteType, NoteWizardMode } from '@/features/notes'
import { FormStack, fadeInClass } from "@/components/shared"
import { cn } from "@/lib/utils"

/**
 * La tarjeta de crédito propia solo paga: no recibe el reembolso del proveedor ni cobra ventas.
 * El cheque de ventas es el recibido en cartera, así que no sirve para devolver dinero al cliente.
 */
function excludedMethodsFor(mode: NoteWizardMode, noteType: NoteType): readonly string[] {
    if (mode === 'purchase') return noteType === 'NOTA_CREDITO' ? ['CREDIT_CARD'] : []
    return noteType === 'NOTA_CREDITO' ? ['CREDIT_CARD', 'CHECK'] : ['CREDIT_CARD']
}

interface NoteStep_PaymentProps {
    mode: NoteWizardMode
    noteType: NoteType
    total: number
    paymentData: PaymentData
    setPaymentData: (data: PaymentData) => void
}

export function NotePaymentStep({
    mode,
    noteType,
    total,
    paymentData,
    setPaymentData,
}: NoteStep_PaymentProps) {
    const isCreditNote = noteType === 'NOTA_CREDITO'

    // Inherit payment methods according to the wizard mode (sales vs purchases)
    const operation: 'sales' | 'purchases' = mode === 'sales' ? 'sales' : 'purchases'

    const labels = isCreditNote
        ? {
              title: mode === 'sales' ? 'Método de Devolución' : 'Método de Reembolso',
              description:
                  mode === 'sales'
                      ? 'Indique cómo se realizará la devolución del dinero (o deje pendiente para saldo a favor).'
                      : 'Seleccione cómo recibió la devolución de dinero (o deje pendiente para crédito a favor).',
              totalLabel: 'Total Documento',
              amountLabel: mode === 'sales' ? 'Monto a Devolver' : 'Monto Reembolsado',
              differencePositiveLabel: 'Excedente / Vuelto',
              differenceNegativeLabel: 'Saldo Pendiente',
              amountModalTitle: mode === 'sales' ? 'Monto a Devolver' : 'Monto a Reembolsar',
          }
        : {
              title: mode === 'sales' ? 'Método de Cobro' : 'Método de Pago',
              description:
                  mode === 'sales'
                      ? 'Seleccione cómo realizará el cobro de esta nota de débito.'
                      : 'Seleccione cómo realizará el pago de esta nota de débito.',
              totalLabel: 'Monto Total Nota',
              amountLabel: mode === 'sales' ? 'Monto a Cobrar' : 'Monto a Pagar',
              differencePositiveLabel: 'Excedente / Vuelto',
              differenceNegativeLabel: mode === 'sales' ? 'Por Cobrar' : 'Deuda Pendiente',
              amountModalTitle: mode === 'sales' ? 'Monto a Cobrar' : 'Monto a Pagar',
          }

    return (
        <div className={cn("w-full h-full flex flex-col", fadeInClass({ from: "bottom", distance: 4, duration: 500 }))}>
            <FormStack>
                <div className="flex flex-col gap-1">
                    <h3 className="font-black tracking-tighter text-foreground uppercase flex items-center gap-3 text-xl">
                        <CheckCircle2 className="h-6 w-6 text-primary" />
                        {labels.title}
                    </h3>
                    <p className="text-sm text-muted-foreground">{labels.description}</p>
                </div>

                <PaymentMethodSelector
                    operation={operation}
                    total={total}
                    paymentData={paymentData}
                    onPaymentDataChange={setPaymentData}
                    excludedMethods={excludedMethodsFor(mode, noteType)}
                    labels={{
                        totalLabel: labels.totalLabel,
                        amountLabel: labels.amountLabel,
                        differencePositiveLabel: labels.differencePositiveLabel,
                        differenceNegativeLabel: labels.differenceNegativeLabel,
                        amountModalTitle: labels.amountModalTitle,
                    }}
                />
            </FormStack>
        </div>
    )
}
